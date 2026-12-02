import { calculateSalesTaxOnExternalRevenue, calculateUsinaFinancialMonths, USINA_ACTUAL_COST_LINES } from './usina-monthly-financial.calculator';
import { calculateUsinaRevenueMonths, RevenueCoverageInput } from './usina-monthly-result.calculator';

describe('Faturamento da usina pela balança', () => {
  const competence = new Date('2026-07-01T00:00:00Z');
  const coverage = (dataset: RevenueCoverageInput['dataset']) => ({
    dataset, scopeDateFrom: competence, scopeDateTo: new Date('2026-07-31'), generatedAt: new Date('2026-08-02'),
  });
  const facts = (['INTERNAL', 'EXTERNAL'] as const).map(revenueType => ({
    revenueType, competence, quantityOriginal: 1, quantityUnit: 'T',
    amount: revenueType === 'INTERNAL' ? '4965280.55' : '4812190.36',
  }));
  it('mostra apenas o valor da balança, inclusive se a base fiscal estiver pendente', () => {
    for (const cov of [[coverage('INTERNAL_REVENUE')], [coverage('INTERNAL_REVENUE'), coverage('EXTERNAL_REVENUE')]]) {
      expect(calculateUsinaRevenueMonths(2026, facts, cov)[6].totalAmount).toBe('4965280.550000');
    }
    expect(calculateUsinaRevenueMonths(2026, facts, [coverage('EXTERNAL_REVENUE')])[6].totalAmount).toBeNull();
    expect(calculateUsinaRevenueMonths(2026, [], [coverage('INTERNAL_REVENUE')])[6].totalAmount).toBe('0.000000');
  });
  it('não soma pedidos ao resultado nem ao acumulado e preserva o imposto sobre a base externa', () => {
    const tax = calculateSalesTaxOnExternalRevenue('4812190.36', '0.10');
    expect(tax).toBe('481219.036000');
    const costs = { ...Object.fromEntries(USINA_ACTUAL_COST_LINES.map(k => [k, 0])), IMPOSTO_VENDA: tax, BRITADOS: '3879955.394' };
    const month = { competence: '2026-07-01', internalRevenue: '4965280.55', externalRevenue: '4812190.36', costs };
    const [july, august] = calculateUsinaFinancialMonths([month, { ...month, competence: '2026-08-01' }]);
    expect(july.revenue).toEqual({ internal: '4965280.550000', external: '4812190.360000', total: '4965280.550000' });
    expect(july.result).toBe('604106.120000');
    expect((Number(july.resultRate) * 100).toFixed(2)).toBe('13.85');
    expect(august.cumulative.revenue).toBe('9930561.100000');
    expect(august.cumulative.result).toBe('1208212.240000');
    const [pending] = calculateUsinaFinancialMonths([{ ...month, externalRevenue: null, costs: { ...costs, IMPOSTO_VENDA: null } }]);
    expect(pending.revenue.total).toBe('4965280.550000');
    expect(pending.result).toBeNull();
  });
});
