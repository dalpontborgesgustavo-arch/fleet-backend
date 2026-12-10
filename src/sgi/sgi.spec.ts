import {
  SgiController,
  SgiEditorGuard,
  SgiReaderGuard,
} from './sgi.controller';
import { day, unpack, MAX_SGI_PDF } from './sgi.rules';
const req = { user: { sub: 'u' } };
const ctx = (role: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u', role } }) }),
  }) as any;
describe('Documentos SGI', () => {
  it('exige perfil interno e permissão expressa de gestão', async () => {
    expect(new SgiReaderGuard().canActivate(ctx('consultor'))).toBe(true);
    for (const role of ['prumare', 'corretor', 'motorista', 'desconhecido'])
      expect(new SgiReaderGuard().canActivate(ctx(role))).toBe(false);
    await expect(
      new SgiEditorGuard({
        user: { findUnique: async () => ({ canManageSgiDocuments: false }) },
      } as any).canActivate(ctx('admin')),
    ).rejects.toThrow();
  });
  it('não revela rascunho, reprovação ou versão substituída ao leitor', async () => {
    const rows = ['Em revisão', 'Reprovado', 'Aprovado', 'Aprovado'].map(
      (status, i) => ({ code: 'PO 001', version: 6 - i, status }),
    );
    const db = {
      user: { findUnique: async () => ({ canManageSgiDocuments: false }) },
      sgiRevision: {
        findMany: async () => rows,
        findUnique: async () => rows[3],
        count: async () => 1,
      },
    };
    const c = new SgiController(db as any);
    expect((await c.list(req)).rows).toEqual([rows[2]]);
    await expect(c.page(req, 'antiga', 1, {} as any)).rejects.toThrow();
  });
  it('conserva as duas aprovadas, só remove mais antigas ao aprovar', async () => {
    const rev = {
      updateMany: jest.fn(async () => ({ count: 1 })),
      findUniqueOrThrow: async () => ({ code: 'PO 001' }),
      findMany: jest.fn(async () => [{ id: 'antiga' }]),
      deleteMany: jest.fn(),
    };
    const tx = { sgiRevision: rev, sgiPage: { deleteMany: jest.fn() } };
    const c = new SgiController({
      user: { findUniqueOrThrow: async () => ({ name: 'Gestor' }) },
      $transaction: async (fn: any) => fn(tx),
    } as any);
    await c.decide(req, 'nova', { status: 'Reprovado' });
    expect(rev.deleteMany).not.toHaveBeenCalled();
    await c.decide(req, 'nova', { status: 'Aprovado' });
    expect(rev.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { code: 'PO 001', status: 'Aprovado' },
        skip: 2,
      }),
    );
    expect(rev.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['antiga'] } },
    });
  });
  it('rejeita datas inexistentes e pacotes truncados', () => {
    expect(() => day('2026-02-30')).toThrow();
    expect(() => unpack(Buffer.from([0, 0, 0, 8, 1]))).toThrow();
    const parts = [Buffer.from('%PDF-1.7'), Buffer.from([255, 216, 255, 217])];
    const buf = Buffer.concat(
      parts.flatMap((x) => {
        const n = Buffer.alloc(4);
        n.writeUInt32BE(x.length);
        return [n, x];
      }),
    );
    expect(unpack(buf).pages).toHaveLength(1);
  });
  it.each([26 * 1024 * 1024, MAX_SGI_PDF, MAX_SGI_PDF + 1])(
    'aplica o limite ao PDF original de %i bytes sem descontar a prévia',
    (n) => {
      const frame = Buffer.alloc(4 + n + 4 + 4);
      frame.writeUInt32BE(n, 0);
      frame.write('%PDF-', 4);
      frame.writeUInt32BE(4, 4 + n);
      frame.set([255, 216, 255, 217], 8 + n);
      if (n > MAX_SGI_PDF) expect(() => unpack(frame)).toThrow(/30 MB/);
      else expect(unpack(frame).pdf.length).toBe(n);
    },
  );
});
