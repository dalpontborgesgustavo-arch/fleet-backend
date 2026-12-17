import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { LojaVendasController } from './vendas.controller';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('Vendas da loja JR', () => {
  const controller = new LojaVendasController();
  it('protege a lista e o detalhe da conferência da loja e rejeita caminhos', async () => {
    const other = { user: { role: 'motorista' } };
    await expect(controller.conferenceMonths(other)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(controller.conference(other, '2026-11')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      controller.conference({ user: { role: 'loja_jr' } }, '../acessos'),
    ).rejects.toThrow(BadRequestException);
  });
  it('separa somente venda a crediário válida sem alterar a extração e sem duplicar a marcação', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jr-entrega-'));
    const previous = process.env.JR_LOJA_VENDAS_DIR;
    process.env.JR_LOJA_VENDAS_DIR = dir;
    const req = { user: { role: 'loja_jr', sub: 'operador' } },
      forbidden = { user: { role: 'motorista', sub: 'outro' } };
    const month = '2026-11';
    const sale = {
      reference: '42',
      date: '2026-11-03',
      series: '1',
      document: '12',
      amount: 1550,
      method: 'crediario',
      kind: 'Venda',
    };
    const body = { ...sale, marked: true };
    try {
      const sync = async (row: object) =>
        writeFile(
          join(dir, month + '.json'),
          JSON.stringify({ payments: [row], through: '2026-11-30' }),
        );
      await sync(sale);
      await expect(
        controller.setDelivery(forbidden, month, body),
      ).rejects.toThrow(ForbiddenException);
      await expect(controller.deliveries(forbidden, month)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(
        controller.setDelivery(req, month, { ...body, reference: '../a' }),
      ).rejects.toThrow();
      await expect(
        controller.setDelivery(req, month, { ...body, amount: 1 }),
      ).rejects.toThrow();
      await Promise.all([
        controller.setDelivery(req, month, body),
        controller.setDelivery(req, month, body),
      ]);
      await sync(sale);
      expect(await controller.deliveries(req, month)).toEqual({
        references: ['42'],
      });
      await controller.setDelivery(req, month, { ...body, marked: false });
      expect(await controller.deliveries(req, month)).toEqual({
        references: [],
      });
      for (const row of [
        { ...sale, canceled: sale.date },
        { ...sale, method: 'pix' },
        { ...sale, kind: 'Recebimento' },
      ]) {
        await sync(row);
        await expect(
          controller.setDelivery(req, month, body),
        ).rejects.toThrow();
      }
    } finally {
      if (previous === undefined) delete process.env.JR_LOJA_VENDAS_DIR;
      else process.env.JR_LOJA_VENDAS_DIR = previous;
      await rm(dir, { recursive: true, force: true });
    }
  });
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
  it('autoriza CEO e administrador individualmente, sem trocar o perfil da loja', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jr-vendas-test-'));
    const previous = process.env.JR_LOJA_VENDAS_DIR;
    process.env.JR_LOJA_VENDAS_DIR = dir;
    try {
      await writeFile(
        join(dir, 'acessos.json'),
        JSON.stringify(['titular', 'admin:gestao']),
      );
      await writeFile(join(dir, '2026-09.json'), '{"rows":[]}');
      for (const user of [
        { role: 'ceo', sub: 'titular' },
        { role: 'admin', sub: 'gestao' },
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
      for (const user of [
        { role: 'ceo', sub: 'outro' },
        { role: 'admin', sub: 'outro' },
        { role: 'admin', sub: 'titular' },
        { role: 'ceo', sub: 'gestao' },
        { role: 'gestor', sub: 'gestao' },
      ]) {
        expect(await controller.access({ user })).toEqual({ allowed: false });
        await expect(controller.month({ user }, '2026-09')).rejects.toBeInstanceOf(
          ForbiddenException,
        );
      }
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
