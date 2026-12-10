import {
  Body,
  CanActivate,
  ConflictException,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  Header,
  Injectable,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtGuard } from '../auth/jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ProductionControlService } from '../production-control/production-control.service';
import { documentAuthor, workAuthors } from './sgi-authors';
import {
  day,
  field,
  invalid,
  unpack,
  internalRoles,
  MAX_SGI_PACKAGE,
} from './sgi.rules';

type RequestUser = { user: { sub: string } };
@Injectable()
export class SgiReaderGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    return internalRoles.has(ctx.switchToHttp().getRequest().user?.role);
  }
}
const meta = {
  id: true,
  code: true,
  title: true,
  version: true,
  approvedOn: true,
  dueOn: true,
  status: true,
  author: true,
  approver: true,
  distribution: true,
  pageCount: true,
} as const;
@Injectable()
export class SgiEditorGuard implements CanActivate {
  constructor(private db: PrismaService) {}
  async canActivate(ctx: ExecutionContext) {
    const u = await this.db.user.findUnique({
      where: { id: ctx.switchToHttp().getRequest<RequestUser>().user.sub },
      select: { canManageSgiDocuments: true },
    });
    if (!u?.canManageSgiDocuments)
      throw new ForbiddenException(
        'Apenas gestores autorizados podem alterar documentos.',
      );
    return true;
  }
}
@Controller('sgi/documentos')
@UseGuards(JwtGuard, SgiReaderGuard)
export class SgiController {
  constructor(private db: PrismaService) {}
  @Get('autores-obras')
  @UseGuards(SgiEditorGuard)
  @Header('Cache-Control', 'private, no-store')
  async authors() {
    const { engineers } = await new ProductionControlService(this.db).catalog();
    return workAuthors(engineers);
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() req: RequestUser) {
    const [u, rows] = await Promise.all([
      this.db.user.findUnique({
        where: { id: req.user.sub },
        select: { canManageSgiDocuments: true },
      }),
      this.db.sgiRevision.findMany({
        select: meta,
        orderBy: [{ code: 'asc' }, { version: 'desc' }],
      }),
    ]);
    const editor = u?.canManageSgiDocuments === true;
    const seen = new Set<string>();
    return {
      editor,
      rows: editor
        ? rows
        : rows.filter((r) => {
            if (r.status !== 'Aprovado' || seen.has(r.code)) return false;
            seen.add(r.code);
            return true;
          }),
    };
  }
  @Get(':id/paginas/:n')
  @Header('Cache-Control', 'private, no-store')
  async page(
    @Req() req: RequestUser,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
    @Res() res: Response,
  ) {
    const doc = await this.db.sgiRevision.findUnique({
      where: { id },
      select: { code: true, status: true, version: true },
    });
    if (!doc) throw new NotFoundException();
    const editor = await this.db.user.findUnique({
      where: { id: req.user.sub },
      select: { canManageSgiDocuments: true },
    });
    if (
      !editor?.canManageSgiDocuments &&
      (doc.status !== 'Aprovado' ||
        (await this.db.sgiRevision.count({
          where: {
            code: doc.code,
            status: 'Aprovado',
            version: { gt: doc.version },
          },
        })))
    )
      throw new NotFoundException();
    const page = await this.db.sgiPage.findUnique({
      where: { revisionId_number: { revisionId: id, number: n } },
      select: { image: true },
    });
    if (!page) throw new NotFoundException();
    res
      .set('X-Content-Type-Options', 'nosniff')
      .type('image/jpeg')
      .send(Buffer.from(page.image));
  }
  @Post()
  @UseGuards(SgiEditorGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_SGI_PACKAGE,
        files: 1,
        fields: 18,
        fieldSize: 2048,
      },
    }),
  )
  async publish(
    @Req() req: RequestUser,
    @Body() b: Record<string, string>,
    @UploadedFile() f?: { buffer: Buffer },
  ) {
    if (!f?.buffer) return invalid('Selecione um PDF.');
    const { pdf, pages } = unpack(f.buffer);
    const code = field(b.code, 50).toUpperCase(),
      title = field(b.title, 200),
      version = Number(b.version);
    if (!/^\d{1,6}$/.test(b.version))
      return invalid('Revisão deve ser um número inteiro.');
    const approvedOn = day(b.revisionDate),
      dueOn = day(b.dueOn);
    if (dueOn <= approvedOn)
      return invalid('O vencimento deve ser posterior à revisão.');
    const requestedAuthor = field(b.author, 150, false),
      distribution = field(b.distribution, 200, false);
    const authors = requestedAuthor ? await this.authors() : [];
    const status = 'Em revisão';
    try {
      return await this.db.$transaction(
        async (tx) => {
          const last = await tx.sgiRevision.findFirst({
            where: { code },
            orderBy: { version: 'desc' },
            select: { version: true, author: true },
          });
          const author = documentAuthor(requestedAuthor, authors, last?.author);
          if (last && last.version >= version)
            throw new ConflictException(
              'Informe uma revisão superior à última cadastrada.',
            );
          if (
            await tx.sgiRevision.count({
              where: { code, status: 'Em revisão' },
            })
          )
            throw new ConflictException(
              'Conclua a revisão em análise antes de cadastrar outra.',
            );
          const rejected = await tx.sgiRevision.findMany({
            where: { code, status: 'Reprovado' },
            select: { id: true },
          });
          const rejectedIds = rejected.map((r) => r.id);
          await tx.sgiPage.deleteMany({
            where: { revisionId: { in: rejectedIds } },
          });
          await tx.sgiRevision.deleteMany({
            where: { id: { in: rejectedIds } },
          });
          return tx.sgiRevision.create({
            data: {
              code,
              title,
              version,
              approvedOn,
              dueOn,
              author,
              distribution,
              status,
              approver: '',
              createdBy: req.user.sub,
              pdf: new Uint8Array(pdf),
              pageCount: pages.length,
              pages: {
                create: pages.map((p, i) => ({
                  number: i + 1,
                  image: new Uint8Array(p),
                })),
              },
            },
            select: meta,
          });
        },
        { isolationLevel: 'Serializable', timeout: 30000 },
      );
    } catch (e) {
      if (['P2002', 'P2034'].includes((e as { code: string })?.code))
        throw new ConflictException(
          'A lista mudou. Atualize antes de tentar novamente.',
        );
      throw e;
    }
  }
  @Post(':id/decisao')
  @UseGuards(SgiEditorGuard)
  async decide(
    @Req() req: RequestUser,
    @Param('id') id: string,
    @Body() b: { status?: string },
  ) {
    if (b.status !== 'Aprovado' && b.status !== 'Reprovado')
      return invalid('Decisão inválida.');
    const u = await this.db.user.findUniqueOrThrow({
      where: { id: req.user.sub },
      select: { name: true },
    });
    const status = b.status;
    await this.db.$transaction(
      async (tx) => {
        const updated = await tx.sgiRevision.updateMany({
          where: { id, status: 'Em revisão' },
          data: {
            status,
            reviewedAt: new Date(),
            reviewedBy: req.user.sub,
            approver: u.name,
          },
        });
        if (updated.count !== 1)
          throw new ConflictException('Esta revisão não está mais em análise.');
        if (status === 'Aprovado') {
          const { code } = await tx.sgiRevision.findUniqueOrThrow({
            where: { id },
            select: { code: true },
          });
          const old = await tx.sgiRevision.findMany({
            where: { code, status },
            orderBy: { version: 'desc' },
            skip: 2,
            select: { id: true },
          });
          const ids = old.map((r) => r.id);
          await tx.sgiPage.deleteMany({ where: { revisionId: { in: ids } } });
          await tx.sgiRevision.deleteMany({ where: { id: { in: ids } } });
        }
      },
      { isolationLevel: 'Serializable' },
    );
    return { ok: true };
  }
  @Post(':id/restaurar')
  @UseGuards(SgiEditorGuard)
  async restore(
    @Req() req: RequestUser,
    @Param('id') id: string,
    @Body() b: { revisionDate: string; dueOn: string },
  ) {
    const approvedOn = day(b.revisionDate),
      dueOn = day(b.dueOn);
    if (dueOn <= approvedOn) return invalid('Confira a próxima revisão.');
    return this.db.$transaction(
      async (tx) => {
        const src = await tx.sgiRevision.findUnique({
          where: { id },
          include: { pages: true },
        });
        if (!src || src.status !== 'Aprovado') throw new NotFoundException();
        const code = src.code,
          latest = await tx.sgiRevision.findFirstOrThrow({
            where: { code },
            orderBy: { version: 'desc' },
            select: { version: true },
          });
        if (
          !(await tx.sgiRevision.count({
            where: { code, status: 'Aprovado', version: { gt: src.version } },
          }))
        )
          throw new ConflictException('A revisão selecionada já está vigente.');
        if (
          await tx.sgiRevision.count({ where: { code, status: 'Em revisão' } })
        )
          throw new ConflictException('Conclua a revisão em análise.');
        return tx.sgiRevision.create({
          data: {
            code,
            title: src.title,
            version: latest.version + 1,
            approvedOn,
            dueOn,
            author: src.author,
            distribution: src.distribution,
            status: 'Em revisão',
            approver: '',
            createdBy: req.user.sub,
            pdf: src.pdf,
            pageCount: src.pageCount,
            pages: {
              create: src.pages.map((p) => ({
                number: p.number,
                image: p.image,
              })),
            },
          },
          select: meta,
        });
      },
      { isolationLevel: 'Serializable', timeout: 30000 },
    );
  }
}
