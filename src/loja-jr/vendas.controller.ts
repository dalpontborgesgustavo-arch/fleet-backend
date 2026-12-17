import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  mkdir,
  open,
  readdir,
  readFile,
  link,
  rm,
  writeFile,
} from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { JwtGuard } from '../auth/jwt.guard';

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

type StoreUser = { role: string; sub?: string };

async function canView(user: StoreUser) {
  if (user.role === 'loja_jr') return true;
  if ((user.role !== 'ceo' && user.role !== 'admin') || !user.sub) return false;
  const grant = user.role === 'admin' ? `admin:${user.sub}` : user.sub;
  try {
    const owners: unknown = JSON.parse(
      await readFile(join(directory(), 'acessos.json'), 'utf8'),
    );
    return Array.isArray(owners) && owners.includes(grant);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw err;
  }
}

async function authorize(user: StoreUser) {
  if (!(await canView(user)))
    throw new ForbiddenException('Acesso restrito à Loja JR.');
}

function directory() {
  return (
    process.env.JR_LOJA_VENDAS_DIR || join(homedir(), '.jr', 'loja-vendas')
  );
}

@Controller('loja/vendas')
@UseGuards(JwtGuard)
export class LojaVendasController {
  private deliveryPath(month: string) {
    if (!monthPattern.test(month))
      throw new BadRequestException('Mês inválido.');
    // Separate from monthly snapshots replaced by the GIV receiver.
    return join(directory(), 'cobrar-na-entrega', month);
  }

  @Get(':month/entregas')
  @Header('Cache-Control', 'private, no-store')
  async deliveries(
    @Req() req: { user: StoreUser },
    @Param('month') month: string,
  ) {
    await authorize(req.user);
    const folder = this.deliveryPath(month);
    try {
      return {
        references: (await readdir(folder))
          .filter((n) => /^\d{1,24}\.json$/.test(n))
          .map((n) => n.slice(0, -5)),
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT')
        return { references: [] };
      throw err;
    }
  }

  @Get('conferencias/meses')
  @Header('Cache-Control', 'private, no-store')
  async conferenceMonths(@Req() req: { user: StoreUser }) {
    await authorize(req.user);
    try {
      return (
        await readdir(join(directory(), 'conferencias'), {
          withFileTypes: true,
        })
      )
        .filter(
          (f) => f.isFile() && /^\d{4}-(0[1-9]|1[0-2])\.json$/.test(f.name),
        )
        .map((f) => f.name.slice(0, -5))
        .sort()
        .reverse();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
  }

  @Get(':month/conferencia')
  @Header('Cache-Control', 'private, no-store')
  async conference(
    @Req() req: { user: StoreUser },
    @Param('month') month: string,
  ) {
    await authorize(req.user);
    if (!monthPattern.test(month))
      throw new BadRequestException('Mês inválido.');
    return this.jsonFile(join(directory(), 'conferencias', month + '.json'));
  }

  @Post(':month/entregas')
  @Header('Cache-Control', 'private, no-store')
  async setDelivery(
    @Req() req: { user: StoreUser },
    @Param('month') month: string,
    @Body()
    b: {
      reference?: string;
      marked?: boolean;
      date?: string;
      amount?: number;
      document?: string;
      series?: string;
    },
  ) {
    await authorize(req.user);
    const folder = this.deliveryPath(month);
    if (
      !req.user.sub ||
      typeof b?.reference !== 'string' ||
      !/^\d{1,24}$/.test(b.reference) ||
      typeof b.marked !== 'boolean'
    )
      throw new BadRequestException('Marcação inválida.');
    let snapshot: {
      payments?: {
        reference: string;
        kind: string;
        method: string;
        date: string;
        amount: number;
        document: string;
        series: string;
        canceled?: string;
      }[];
      through: string;
    };
    try {
      snapshot = JSON.parse(
        await readFile(join(directory(), month + '.json'), 'utf8'),
      );
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT')
        throw new NotFoundException('Período indisponível.');
      throw err;
    }
    const matches = snapshot.payments?.filter(
      (r) =>
        r.reference === b.reference &&
        r.method === 'crediario' &&
        r.kind === 'Venda',
    );
    const sale = matches?.[0];
    if (
      matches?.length !== 1 ||
      !sale ||
      sale.amount <= 0 ||
      sale.date.slice(0, 7) !== month ||
      sale.date !== b.date ||
      sale.amount !== b.amount ||
      sale.document !== b.document ||
      sale.series !== b.series ||
      (b.marked && sale.canceled && sale.canceled <= snapshot.through)
    )
      throw new ConflictException(
        'Venda alterada, cancelada ou não encontrada. Atualize o fechamento.',
      );
    const dest = join(folder, b.reference + '.json');
    if (b.marked) {
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const tmp = join(folder, randomUUID() + '.tmp');
      try {
        await writeFile(
          tmp,
          JSON.stringify({
            reference: b.reference,
            by: req.user.sub,
            at: new Date().toISOString(),
          }),
          { flag: 'wx', mode: 0o600 },
        );
        try {
          await link(tmp, dest);
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
        }
      } finally {
        await rm(tmp, { force: true });
      }
    } else {
      await rm(dest, { force: true });
    }
    return { reference: b.reference, marked: b.marked };
  }
  @Get('acesso')
  @Header('Cache-Control', 'private, no-store')
  async access(@Req() req: { user: StoreUser }) {
    return { allowed: await canView(req.user) };
  }

  @Get('meses')
  @Header('Cache-Control', 'private, no-store')
  async months(@Req() req: { user: StoreUser }) {
    await authorize(req.user);
    try {
      const entries = await readdir(directory(), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
        .map((entry) => entry.name.slice(0, -5))
        .filter((month) => monthPattern.test(month))
        .sort()
        .reverse();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  @Get('ranking/indice')
  @Header('Cache-Control', 'private, no-store')
  async ranking(@Req() req: { user: StoreUser }) {
    await authorize(req.user);
    return this.jsonFile(join(directory(), 'ranking', 'indice.json'));
  }

  @Get('ranking/:version/:year/:seller')
  @Header('Cache-Control', 'private, no-store')
  async seller(
    @Req() req: { user: StoreUser },
    @Param('version') version: string,
    @Param('year') year: string,
    @Param('seller') seller: string,
  ) {
    await authorize(req.user);
    if (
      !/^\d{8}T\d{12}Z$/.test(version) ||
      !/^\d{4}$/.test(year) ||
      !/^(?:\d{1,10}|sem)$/.test(seller)
    ) {
      throw new BadRequestException('Seleção de vendedor inválida.');
    }
    return this.jsonFile(
      join(directory(), 'ranking', version, `${year}-${seller}.json`),
    );
  }

  @Get(':month')
  @Header('Cache-Control', 'private, no-store')
  async month(@Req() req: { user: StoreUser }, @Param('month') month: string) {
    await authorize(req.user);
    if (!monthPattern.test(month))
      throw new BadRequestException('Mês inválido.');
    return this.jsonFile(join(directory(), month + '.json'));
  }

  private async jsonFile(path: string) {
    try {
      const file = await open(path, 'r');
      return new StreamableFile(file.createReadStream(), {
        type: 'application/json; charset=utf-8',
      });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT')
        throw new NotFoundException('Período indisponível.');
      throw err;
    }
  }
}
