import { parseProductiveHours,LucasProductiveHoursService,readProductiveHours } from './lucas-productive-hours';
const branches=['FRETE','ENTRADASIMPLESFRETE','NFENTRADAFRETE'];
const row={branch:'FRETE',companyId:1,vehicleId:15,classifierId:375,facts:13,hours:'118.5'};
const sample={schema:'lucas.hours.v1',competence:'2026-08',generatedAt:'2026-09-01T03:00:00Z',unit:'HR',companies:[1,4],rows:[row],controls:branches.map((branch,i)=>({branch,facts:i?0:13,hours:i?'0':'118.5'}))};
const now=Date.parse('2026-12-01T12:00:00Z');
describe('horas produtivas por veículo',()=>{
  it('reconcilia HR, três ramos e empresas, recusando classificação, duplicata e total inválidos',()=>{
    expect(parseProductiveHours(sample,now).rows[0].hours).toBe('118.500000');
    for(const patch of [{unit:'DIA'},{rows:[row,row]},{controls:sample.controls.slice(1)},{rows:[{...row,classifierId:366}]},{rows:[{...row,hours:'119'}]},{companies:[1]}]) expect(()=>parseProductiveHours({...sample,...patch},now)).toThrow();
  });
  it('preserva a edição e lê o veículo pelo ID, mesmo com JSONB reordenado; alteração de recibo não passa',async()=>{
    jest.useFakeTimers().setSystemTime(now);
    try {
      let metadata:any;
      const db:any={usinaSyncRun:{upsert:jest.fn(async (args:any)=>({scopeMetadata:metadata??=args.create.scopeMetadata})),findFirst:jest.fn(async()=>({scopeMetadata:metadata}))}};
      const svc=new LucasProductiveHoursService(db);
      await svc.sync(sample);await svc.sync(sample);
      metadata.rows=metadata.rows.map((x:any)=>Object.fromEntries(Object.entries(x).reverse()));
      expect((await readProductiveHours(db,new Date('2026-08-01'))).get('15')).toBe(118.5);
      expect((await readProductiveHours(db,new Date('2026-08-01'))).get('16')).toBeUndefined();
      metadata.hash='corrupt';expect((await readProductiveHours(db,new Date('2026-08-01'))).size).toBe(0);
      await expect(svc.sync(sample)).rejects.toThrow();
    } finally {jest.useRealTimers();}
  });
});
