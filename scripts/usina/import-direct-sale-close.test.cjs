const test = require('node:test'),
  assert = require('node:assert/strict');
const { buildClose } = require('./import-direct-sale-close.cjs');
const line = {
  invoiceKey: '1'.repeat(44),
  line: 1,
  issueDate: '2026-01-20',
  classification: 'DIRECT_ASPHALT',
  linkEvidence: 'fornecimento conciliado',
  netExFreight: '100.01',
};
const body = {
  companyId: 'JR_CONSTRUCOES',
  unitId: 'USINA_ASFALTO_ICARA',
  month: '2026-01',
  kind: 'INVOICES_CLOSED',
  asOf: '2026-02-10T12:00:00Z',
  complete: true,
  reference: 'revisao 1',
  controlCount: 3,
  controlTotal: '300.03',
  lines: [
    line,
    { ...line, line: 2, classification: 'JR_WORK', netExFreight: '200.02' },
    { ...line, line: 3, classification: 'CANCELLED' },
  ],
};
test('só notas diretas; exclui obra e cancelamentos', () =>
  assert.equal(buildClose(body).base, '100.010000'));
test('não fecha com nota de outro mês, duplicidade, item indefinido ou diferença de controle', () => {
  for (const update of [
    { complete: false },
    { controlTotal: '10' },
    { lines: [line, line, line] },
    { lines: [{ ...line, issueDate: '2026-02-01' }, ...body.lines.slice(1)] },
    { lines: [{ ...line, classification: 'UNKNOWN' }, ...body.lines.slice(1)] },
  ])
    assert.throws(() => buildClose({ ...body, ...update }));
});
