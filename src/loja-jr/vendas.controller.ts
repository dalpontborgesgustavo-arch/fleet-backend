import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { open, readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { JwtGuard } from '../auth/jwt.guard';

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

type StoreUser = { role: string; sub?: string };

async function canView(user: StoreUser) {
  if (user.role === 'loja_jr') return true;
  if (user.role !== 'ceo' || !user.sub) return false;
  try {
    const owners: unknown = JSON.parse(
      await readFile(join(directory(), 'acessos.json'), 'utf8'),
    );
    return Array.isArray(owners) && owners.includes(user.sub);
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
