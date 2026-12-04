import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { LojaVendasController } from './vendas.controller';

describe('Vendas da loja JR', () => {
  const controller = new LojaVendasController();
  it.each(['gestor', 'prumare', 'motorista', 'admin'])(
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
  it.each(['loja_jr', 'ceo'])(
    'limita os arquivos aos meses válidos (%s)',
    async (role) => {
      await expect(
        controller.month({ user: { role } }, '../arquivo'),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});
