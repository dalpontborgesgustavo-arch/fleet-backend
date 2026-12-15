import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  truckAccess,
  truckScope,
  tripUpdates,
  type TripRow,
} from './truck-production.rules';
import { TruckProductionController } from './truck-production.controller';
const actor = {
  role: 'administrativo_producao',
  sub: '74e73363-6194-4073-94b3-2b95531313d3',
};
const scope = truckScope('2026-12');
const monday: TripRow = {
  period: 'DAY',
  start: '2026-11-30',
  quantity: 4,
  justification: null,
};
const sunday: TripRow = { ...monday, start: '2026-12-06', quantity: 6 };
const week = { ...monday, period: 'WEEK', quantity: 10 };
const month = { ...week, start: '2026-12-01', period: 'MONTH', quantity: 10 };
const apply = (rows: TripRow[], changes: unknown, today = '2027-01-05') =>
  tripUpdates(scope, rows, changes, today);

describe('Produção de caminhões', () => {
  it('autoriza somente o administrador e a conta de produção de Lucas Figueira', async () => {
    expect(truckAccess(actor)).toBe(actor.sub);
    expect(truckAccess({ role: 'admin', sub: 'admin' })).toBe('admin');
    const api = new TruckProductionController({} as never);
    for (const user of [
      undefined,
      { ...actor, sub: 'outra' },
      { ...actor, role: 'motorista' },
      { role: 'licitacao_gestor', sub: 'outro' },
    ]) {
      await expect(api.list({ user }, '2026-12')).rejects.toThrow(
        ForbiddenException,
      );
      await expect(api.save({ user }, {})).rejects.toThrow(ForbiddenException);
    }
  });
  it('recusa valores fracionários, negativos, datas inválidas e chaves repetidas', () => {
    for (const quantity of [-1, 1.5, undefined, '', false, Infinity])
      expect(() => apply([], [{ ...monday, quantity }])).toThrow(
        BadRequestException,
      );
    for (const change of [
      { ...week, start: '2026-12-06' },
      { ...month, start: '2026-12-03' },
      { ...sunday, start: '2026-12-32' },
      { ...monday, start: '2026-11-29' },
    ])
      expect(() => apply([], [change])).toThrow(BadRequestException);
    expect(() => apply([], [sunday], '2026-12-05')).toThrow();
    expect(() => apply([], [sunday, sunday])).toThrow();
    expect(apply([], [{ ...monday, quantity: 0 }])[0].quantity).toBe(0);
  });
  it('não antecipa cobranças e exige justificativa após o fechamento ou no último lançamento', () => {
    expect(apply([week], [monday], '2026-12-02')).toHaveLength(1);
    expect(() => apply([week], [monday], '2026-12-07')).toThrow(/Justifique/);
    expect(() => apply([week], [sunday], '2026-12-06')).toThrow(/Justifique/);
    expect(() => apply([sunday], [{ ...week, justification: '  ' }])).toThrow(
      /Justifique/,
    );
    expect(
      apply([sunday], [{ ...week, justification: ' Chuva ' }])[0].justification,
    ).toBe('Chuva');
  });
  it('considera a semana inteira mas separa a meta mensal, inclusive na virada do ano', () => {
    expect(apply([week], [monday, sunday])).toHaveLength(2);
    expect(() => apply([week, month], [monday, sunday])).toThrow(/mês/);
    expect(
      apply([week], [monday, sunday, { ...month, justification: 'Sem carga' }]),
    ).toHaveLength(3);
    expect(() => apply([{ ...month, start: '2026-11-01' }], [monday])).toThrow(
      /mês/,
    );
    expect(
      apply(
        [{ ...week, start: '2026-12-28' }],
        [{ ...sunday, start: '2027-01-03', quantity: 10 }],
      ),
    ).toHaveLength(1);
  });
  it('limpa o motivo ao bater a meta, inclusive após edição, e valida exclusão', () => {
    const justified = { ...week, justification: 'Pneu' };
    expect(apply([monday, justified], [sunday])).toEqual([sunday, week]);
    expect(() =>
      apply([monday, sunday, week], [{ ...sunday, quantity: null }]),
    ).toThrow(/Justifique/);
    expect(
      apply([monday], [{ ...monday, quantity: null }])[0].quantity,
    ).toBeNull();
  });
});
