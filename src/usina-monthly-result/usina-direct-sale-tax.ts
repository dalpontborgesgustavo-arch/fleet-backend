import { Prisma } from '@prisma/client';

type Source = {
  kind: string;
  asOf: Date;
  base: Prisma.Decimal;
  itemCount: number;
  reference: string;
};

// Estimates never complete a partial invoice month, nor are they added to invoices.
export function directSaleTax(
  sources: Source[],
  weighings: { amount: Prisma.Decimal }[],
  hasScale: boolean,
) {
  const latest = sources.reduce<Source | undefined>(
    (a, b) => (!a || b.asOf > a.asOf ? b : a),
    undefined,
  );
  const closed = latest?.kind === 'INVOICES_CLOSED' ? latest : null;
  const base =
    closed?.base ??
    (hasScale
      ? weighings.reduce((sum, w) => sum.plus(w.amount), new Prisma.Decimal(0))
      : null);
  return {
    basis: closed
      ? 'INVOICES_CLOSED'
      : base === null
        ? 'UNAVAILABLE'
        : 'WEIGHBRIDGE_VEN',
    base: base?.toFixed(6) ?? null,
    amount:
      base
        ?.mul('0.0773')
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
        .toFixed(2) ?? null,
    rate: '0.0773',
    itemCount: closed?.itemCount ?? (hasScale ? weighings.length : null),
    asOf: closed?.asOf.toISOString() ?? null,
    reference: closed?.reference ?? null,
  };
}
