import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  LUCAS_FIGUEIRA_ID,
  type ProductionActor,
} from './production-control.access';
import { civilWeeks } from './production-civil-week';
import {
  optionalText,
  parseCompetence,
  parseDateInMonth,
} from './production-control.rules';

export function truckAccess(actor?: ProductionActor) {
  if (
    !actor?.sub ||
    !(
      actor.role === 'admin' ||
      (actor.role === 'administrativo_producao' &&
        actor.sub === LUCAS_FIGUEIRA_ID)
    )
  ) {
    throw new ForbiddenException('Sem acesso à produção de caminhões.');
  }
  return actor.sub;
}
export type TripRow = {
  period: string;
  start: string;
  quantity: number;
  justification: string | null;
};
const key = (r: Pick<TripRow, 'period' | 'start'>) => r.period + ':' + r.start;
const endOfMonth = (date: string) =>
  new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0))
    .toISOString()
    .slice(0, 10);

export function truckScope(value: unknown) {
  const month = parseCompetence(value);
  const weeks = civilWeeks(month);
  const first = weeks[0].start;
  const last = weeks[weeks.length - 1].end;
  // Include complete neighbouring months to check their targets when a week spans two months.
  return {
    month,
    weeks,
    first,
    last,
    where: {
      OR: [
        {
          period: 'WEEK',
          start: { gte: new Date(first), lte: new Date(last) },
        },
        {
          period: { in: ['DAY', 'MONTH'] },
          start: {
            gte: new Date(first.slice(0, 7) + '-01'),
            lte: new Date(endOfMonth(last)),
          },
        },
      ],
    },
  };
}

type Scope = ReturnType<typeof truckScope>;
type Change = Omit<TripRow, 'quantity'> & { quantity: number | null };

function parseChanges(input: unknown, scope: Scope, today: string) {
  if (!Array.isArray(input) || !input.length || input.length > 52)
    throw new BadRequestException('Informe as alterações de um caminhão.');
  const changes = new Map<string, Change>();
  for (const item of input as unknown[]) {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      throw new BadRequestException('Lançamento inválido.');
    const {
      period,
      start,
      quantity,
      justification: reason,
    } = item as Record<string, unknown>;
    if (typeof start !== 'string' || typeof period !== 'string')
      throw new BadRequestException('Informe período e data.');
    parseDateInMonth(start, String(start).slice(0, 7));
    const allowed =
      period === 'DAY'
        ? start >= scope.first &&
          start <= scope.last &&
          start >= '2026-10-01' &&
          start <= today
        : period === 'WEEK'
          ? scope.weeks.some((w) => w.start === start)
          : period === 'MONTH' &&
            start.endsWith('-01') &&
            start >= '2026-10-01' &&
            start.slice(0, 7) >= scope.first.slice(0, 7) &&
            start <= scope.last;
    const id = key({ period, start });
    if (!allowed || changes.has(id))
      throw new BadRequestException('Data inválida, futura ou repetida.');
    if (
      quantity !== null &&
      (typeof quantity !== 'number' ||
        !Number.isInteger(quantity) ||
        quantity < 0 ||
        quantity > 999999999)
    )
      throw new BadRequestException(
        'Informe viagens em números inteiros a partir de zero.',
      );
    const justification = optionalText(reason, 500);
    if (justification && (period === 'DAY' || quantity === null))
      throw new BadRequestException(
        'Justifique uma previsão semanal ou mensal.',
      );
    changes.set(id, { period, start, quantity, justification });
  }
  return changes;
}

// Validate the final state atomically: changing several days must not require a
// reason for a temporary shortfall halfway through the save.
export function tripUpdates(
  scope: Scope,
  before: TripRow[],
  input: unknown,
  today: string,
) {
  const changes = parseChanges(input, scope, today);
  const records = new Map(before.map((r) => [key(r), r]));
  const days = new Set<string>();
  for (const [id, r] of changes) {
    if (r.period === 'DAY') days.add(r.start);
    if (
      r.period === 'MONTH' &&
      !r.start.startsWith(scope.month) &&
      r.quantity !== records.get(id)?.quantity
    )
      throw new BadRequestException(
        'Altere a previsão mensal no mês correspondente.',
      );
    if (r.quantity === null) records.delete(id);
    else records.set(id, { ...r, quantity: r.quantity });
  }
  for (const [id, r] of records) {
    if (r.period === 'DAY') continue;
    const end =
      r.period === 'WEEK'
        ? scope.weeks.find((w) => w.start === r.start)!.end
        : endOfMonth(r.start);
    const affected = [...days].some((d) => r.start <= d && d <= end);
    if (!affected && !changes.has(id)) continue;
    let total = 0;
    for (const entry of records.values()) {
      if (
        entry.period === 'DAY' &&
        entry.start >= r.start &&
        entry.start <= end
      )
        total += entry.quantity;
    }
    if (total >= r.quantity) {
      if (r.justification) changes.set(id, { ...r, justification: null });
    } else if (
      !r.justification &&
      (end < today || (end === today && records.has('DAY:' + end)))
    ) {
      const label = r.period === 'WEEK' ? 'semana' : 'mês';
      throw new BadRequestException(
        'Justifique as viagens abaixo da previsão do período (' +
          label +
          ' de ' +
          r.start.split('-').reverse().join('/') +
          ').',
      );
    }
  }
  return [...changes.values()];
}
