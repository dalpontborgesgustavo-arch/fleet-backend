import { BucketActivationCacheService } from './bucket-activation-cache.service';
import { truckCatalog, truckMatch } from './truck-scope';
const truck = {
  active: true,
  fleet: '01',
  plate: 'ABC-1234',
  tipoFrota: 'Caminhões',
};
const machine = {
  active: true,
  fleet: '02',
  plate: 'DEF-1234',
  tipoFrota: 'Máquinas',
};
describe('restrição individual de caminhões', () => {
  it('não concede placas ambíguas, inativas ou só por número de frota', () => {
    expect(truckCatalog([truck, { ...machine, plate: 'ABC1C34' }])).toEqual([]);
    expect(truckCatalog([{ ...truck, active: false }])).toEqual([]);
    expect(truckMatch('FROTA 02 - ABC-1234', truckCatalog([truck]))).toBe(
      false,
    );
  });
  it('recalcula eventos, opções e totais e recusa acesso direto a máquina', async () => {
    const date = '2026-12-07';
    const vehicleOptions = [
      { id: 't', plate: 'FROTA 01 - ABC1C34', name: 'truck' },
      { id: 'm', plate: 'DEF1234', name: 'machine' },
    ];
    const rows = vehicleOptions.map((v) => ({
      date,
      vehicleId: v.id,
      vehiclePlate: v.plate,
      vehicleName: v.name,
      events: [],
      activations: 2,
    }));
    const cache = new BucketActivationCacheService({
      vehicle: { findMany: async () => [truck, machine] },
      bucketActivationDailySnapshot: {
        findMany: async () => [
          {
            date,
            sourceSyncedAt: new Date(),
            payload: { vehicleOptions, rows, source: { secret: 'unfiltered' } },
          },
        ],
      },
    } as never);
    const range = { from: date, to: date };
    const data = await cache.getDaily(range, 'financeiro', true);
    expect(data.source).toMatchObject({ vehicleScope: 'jr-trucks' });
    expect(JSON.stringify(data)).not.toMatch(/unfiltered|machine/);
    expect(data.summary.totalActivations).toBe(2);
    await expect(
      cache.getDaily({ ...range, vehicleId: 'm' }, 'financeiro', true),
    ).rejects.toMatchObject({ status: 403 });
    expect(
      (await cache.getDaily(range, 'financeiro')).summary.totalActivations,
    ).toBe(4);
  });
});
