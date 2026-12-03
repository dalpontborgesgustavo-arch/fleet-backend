// Run only in a dedicated, disposable database created expressly for this rehearsal.
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const { SgiController } = require('../../dist/src/sgi/sgi.controller');
const url = new URL(process.env.DATABASE_URL);
if (
  !['localhost', '127.0.0.1'].includes(url.hostname) ||
  url.pathname !== '/sgi_rehearsal'
)
  throw Error('Isolated local SGI database required.');
const db = new PrismaClient(),
  c = new SgiController(db),
  editor = { user: { sub: 'editor' } },
  reader = { user: { sub: 'reader' } };
async function main() {
  assert.equal(await db.sgiRevision.count(), 0);
  await db.$executeRaw`INSERT INTO "User" ("id","name","canManageSgiDocuments") VALUES ('editor','Editor de teste',true),('reader','Leitor de teste',false)`;
  const parts = [
    Buffer.from('%PDF-1.7\n% synthetic transport fixture'),
    Buffer.from([255, 216, 255, 217]),
  ];
  const buffer = Buffer.concat(
    parts.flatMap((p) => {
      const n = Buffer.alloc(4);
      n.writeUInt32BE(p.length);
      return [n, p];
    }),
  );
  const post = (version) =>
    c.publish(
      editor,
      {
        code: 'QA-PO',
        title: 'Somente teste',
        version: String(version),
        revisionDate: '2026-12-03',
        dueOn: '2027-12-03',
      },
      { buffer },
    );
  const approve = (r) => c.decide(editor, r.id, { status: 'Aprovado' });
  const v4 = await post(4);
  assert.equal((await c.list(reader)).rows.length, 0);
  await approve(v4);
  const v5 = await post(5);
  assert.deepEqual(
    (await c.list(reader)).rows.map((r) => r.version),
    [4],
  );
  await assert.rejects(c.page(reader, v5.id, 1, {}));
  await approve(v5);
  await assert.rejects(c.page(reader, v4.id, 1, {}));
  const v6 = await post(6);
  await approve(v6);
  assert.equal(await db.sgiRevision.count(), 2);
  assert.equal(await db.sgiPage.count(), 2);
  assert.equal(await db.sgiRevision.findUnique({ where: { id: v4.id } }), null);
  const restored = await c.restore(editor, v5.id, {
    revisionDate: '2026-12-03',
    dueOn: '2027-12-03',
  });
  assert.equal(restored.version, 7);
  assert.equal((await c.list(reader)).rows[0].version, 6);
  await approve(restored);
  assert.deepEqual(
    (await c.list(editor)).rows.map((x) => x.version),
    [7, 6],
  );
  const v8 = await post(8);
  await c.decide(editor, v8.id, { status: 'Reprovado' });
  assert.equal((await c.list(reader)).rows[0].version, 7);
  console.log(
    'OK: pendente, aprovar, reprovar, preservar versão vigente, restringir páginas, expurgar antiga e restaurar anterior.',
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
