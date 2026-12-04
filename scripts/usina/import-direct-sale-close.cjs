// Closed fiscal reconciliation, not a source of estimates. Dry run by default.
const { readFileSync } = require('node:fs');
const { Prisma, PrismaClient } = require('@prisma/client');
const context = { companyId: 'JR_CONSTRUCOES', unitId: 'USINA_ASFALTO_ICARA' };
function buildClose(p) {
  const check = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  check(
    p.companyId === context.companyId && p.unitId === context.unitId,
    'Unidade incorreta',
  );
  check(/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month), 'Competência inválida');
  const competence = new Date(p.month + '-01T00:00:00Z'),
    asOf = new Date(p.asOf);
  const end = new Date(competence);
  end.setUTCMonth(end.getUTCMonth() + 1);
  check(
    asOf >= end && asOf <= new Date(),
    'Data da conciliação inválida ou mês ainda aberto',
  );
  check(
    typeof p.reference === 'string' && p.reference.trim().length > 0,
    'Informe o recibo da conferência do Faturamento',
  );
  check(
    p.kind === 'INVOICES_CLOSED' || p.kind === 'REOPENED',
    'Estado inválido',
  );
  const head = {
    ...context,
    competence,
    kind: p.kind,
    asOf,
    reference: p.reference.trim(),
  };
  if (p.kind === 'REOPENED')
    return { ...head, base: '0', itemCount: 0, evidence: [] };
  check(
    p.complete === true &&
      Array.isArray(p.lines) &&
      Number.isInteger(p.controlCount) &&
      p.controlCount === p.lines.length,
    'Conciliação incompleta',
  );
  const ids = new Set();
  let sum = new Prisma.Decimal(0),
    all = new Prisma.Decimal(0),
    count = 0;
  const evidence = p.lines.map((row) => {
    check(
      typeof row.invoiceKey === 'string' &&
        /^\d{44}$/.test(row.invoiceKey) &&
        Number.isSafeInteger(row.line) &&
        row.line > 0,
      'Chave de NF-e ou item inválido',
    );
    const id = row.invoiceKey + ':' + row.line;
    check(!ids.has(id), 'Item fiscal duplicado');
    ids.add(id);
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(row.issueDate) &&
        row.issueDate.slice(0, 7) === p.month &&
        new Date(row.issueDate + 'T00:00:00Z').toISOString().slice(0, 10) ===
          row.issueDate,
      'Nota fora da competência de emissão',
    );
    check(
      ['DIRECT_ASPHALT', 'JR_WORK', 'OWN', 'OTHER', 'CANCELLED'].includes(
        row.classification,
      ),
      'Linha com classificação não resolvida',
    );
    check(
      typeof row.netExFreight === 'string' &&
        /^\d+(\.\d{1,6})?$/.test(row.netExFreight),
      'Valor líquido sem frete inválido',
    );
    const v = new Prisma.Decimal(row.netExFreight);
    if (row.classification !== 'CANCELLED') all = all.plus(v);
    if (row.classification === 'DIRECT_ASPHALT') {
      check(
        typeof row.linkEvidence === 'string' && row.linkEvidence.trim(),
        'Informe a evidência de fornecimento direto',
      );
      sum = sum.plus(v);
      count++;
    }
    return {
      invoiceKey: row.invoiceKey,
      line: row.line,
      issueDate: row.issueDate,
      classification: row.classification,
      netExFreight: row.netExFreight,
      linkEvidence: row.linkEvidence || null,
    };
  });
  check(
    typeof p.controlTotal === 'string' && all.eq(p.controlTotal),
    'Total fiscal de controle divergente',
  );
  return { ...head, base: sum.toFixed(6), itemCount: count, evidence };
}
async function main() {
  const [file, flag, ...rest] = process.argv.slice(2);
  if (!file || rest.length || (flag && flag !== '--apply'))
    throw new Error(
      'Uso: node scripts/usina/import-direct-sale-close.cjs fechamento.json [--apply]',
    );
  const data = buildClose(JSON.parse(readFileSync(file, 'utf8')));
  console.log({
    mode: flag ? 'apply' : 'dry run',
    month: data.competence.toISOString().slice(0, 7),
    kind: data.kind,
    base: data.base,
    items: data.itemCount,
  });
  if (!flag) return;
  const db = new PrismaClient();
  try {
    await db.$transaction(
      async (tx) => {
        const { companyId, unitId, competence, asOf } = data;
        const prior = await tx.usinaDirectSaleTaxSource.findFirst({
          where: { companyId, unitId, competence },
          orderBy: { asOf: 'desc' },
        });
        if (prior && prior.asOf >= asOf)
          throw new Error(
            'Já existe revisão com essa data ou posterior. Nada alterado.',
          );
        await tx.usinaDirectSaleTaxSource.create({ data });
      },
      { isolationLevel: 'Serializable' },
    );
  } finally {
    await db.$disconnect();
  }
}
module.exports = { buildClose };
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
