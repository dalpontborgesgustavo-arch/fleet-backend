import { Prisma } from '@prisma/client';
import { directSaleTax } from './usina-direct-sale-tax';
const amount = new Prisma.Decimal('2378746.16');
const close = {
  kind: 'INVOICES_CLOSED',
  base: new Prisma.Decimal('100'),
  asOf: new Date('2026-02-01'),
  itemCount: 1,
  reference: 'fiscal',
};
describe('imposto gerencial de venda direta', () => {
  it('concilia a estimativa de janeiro sem notas; distingue zero de ausência de cobertura', () => {
    expect(directSaleTax([], [{ amount }], true)).toMatchObject({
      basis: 'WEIGHBRIDGE_VEN',
      amount: '183877.08',
    });
    expect(directSaleTax([], [], true).amount).toBe('0.00');
    expect(directSaleTax([], [], false).amount).toBeNull();
  });
  it('substitui integralmente a estimativa pelo fechamento, mesmo se fechado em zero; reabertura retorna à estimativa', () => {
    expect(directSaleTax([close], [{ amount }], true)).toMatchObject({
      basis: 'INVOICES_CLOSED',
      amount: '7.73',
    });
    expect(
      directSaleTax(
        [{ ...close, base: new Prisma.Decimal(0) }],
        [{ amount }],
        true,
      ).amount,
    ).toBe('0.00');
    expect(
      directSaleTax(
        [{ ...close, kind: 'REOPENED', asOf: new Date('2026-03-01') }, close],
        [{ amount }],
        true,
      ).basis,
    ).toBe('WEIGHBRIDGE_VEN');
  });
});
