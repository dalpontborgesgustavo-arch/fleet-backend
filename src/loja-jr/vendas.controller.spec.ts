import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { LojaVendasController } from './vendas.controller';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('Vendas da loja JR', () => {
  const controller = new LojaVendasController();
  it('protege o ranking e seus arquivos de detalhe pela mesma autorização da loja', async () => {
    const user = { role: 'motorista' };
    const version = '20261204T150000000000Z';
    await expect(controller.ranking({ user })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      controller.seller({ user }, version, '2026', '123'),
    ).rejects.toThrow(ForbiddenException);
    for (const invalid of [
      ['..', '2026', '123'],
      [version, '../2026', '123'],
      [version, '2026', '../acessos'],
    ]) {
      await expect(
        controller.seller(
          { user: { role: 'loja_jr' } },
          invalid[0],
          invalid[1],
          invalid[2],
        ),
      ).rejects.toThrow(BadRequestException);
    }
  });
  it('autoriza individualmente o CEO e entrega o mesmo arquivo ao perfil da loja', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jr-vendas-test-'));
    const previous = process.env.JR_LOJA_VENDAS_DIR;
    process.env.JR_LOJA_VENDAS_DIR = dir;
    try {
      await writeFile(join(dir, 'acessos.json'), JSON.stringify(['titular']));
      await writeFile(join(dir, '2026-09.json'), '{"rows":[]}');
      for (const user of [
        { role: 'ceo', sub: 'titular' },
        { role: 'loja_jr', sub: 'loja' },
      ]) {
        expect(await controller.access({ user })).toEqual({ allowed: true });
        expect(await controller.months({ user })).toEqual(['2026-09']);
        const chunks: Buffer[] = [];
        const file = await controller.month({ user }, '2026-09');
        for await (const chunk of file.getStream())
          chunks.push(Buffer.from(chunk));
        expect(JSON.parse(Buffer.concat(chunks).toString())).toEqual({
          rows: [],
        });
      }
      expect(
        await controller.access({ user: { role: 'ceo', sub: 'outro' } }),
      ).toEqual({ allowed: false });
      await expect(
        controller.month({ user: { role: 'ceo', sub: 'outro' } }, '2026-09'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    } finally {
      if (previous === undefined) delete process.env.JR_LOJA_VENDAS_DIR;
      else process.env.JR_LOJA_VENDAS_DIR = previous;
      await rm(dir, { recursive: true, force: true });
    }
  });
  it.each(['gestor', 'prumare', 'motorista', 'admin', 'ceo'])(
    'protege os lançamentos e períodos de outros perfis (%s)',
    async (role) => {
      const request = { user: { role } };
      await expect(controller.months(request)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(controller.month(request, '2026-09')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );
  it.each(['loja_jr'])(
    'limita os arquivos aos meses válidos (%s)',
    async (role) => {
      await expect(
        controller.month({ user: { role } }, '../arquivo'),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});
