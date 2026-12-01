import { parseProductiveHours,LucasProductiveHoursService,readProductiveHours } from './lucas-productive-hours';
const branches=['FRETE','ENTRADASIMPLESFRETE','NFENTRADAFRETE'];
const row={branch:'FRETE',companyId:1,vehicleId:15,classifierId:375,facts:13,hours:'118.5'};
const sample={schema:'lucas.hours.v1',competence:'2026-07',generatedAt:'2026-09-01T03:00:00Z',unit:'HR',companies:[1,4],rows:[row],controls:branches.map((branch,i)=>({branch,facts:i?0:13,hours:i?'0':'118.5'}))};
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
      expect(db.usinaSyncRun.upsert.mock.calls[0][0].create).toMatchObject({syncMode:'full',scopeDateFrom:new Date('2026-07-01'),scopeDateTo:new Date('2026-07-31')});
      metadata.rows=metadata.rows.map((x:any)=>Object.fromEntries(Object.entries(x).reverse()));
      expect((await readProductiveHours(db,new Date('2026-07-01'))).get('15')).toBe(118.5);
      expect((await readProductiveHours(db,new Date('2026-07-01'))).get('16')).toBeUndefined();
      metadata.hash='corrupt';expect((await readProductiveHours(db,new Date('2026-07-01'))).size).toBe(0);
      await expect(svc.sync(sample)).rejects.toThrow();
    } finally {jest.useRealTimers();}
  });
});
const origins=[
  {branch:'FRETE',nativeId:64824,documentNumber:'94170',serviceDate:'2026-08-11',counted:true},
  {branch:'ENTRADASIMPLESFRETE',nativeId:408076,documentNumber:'941631',serviceDate:'2026-08-05',counted:false},
].map(x=>({...x,companyId:1,vehicleId:509,fleet:69,workId:501,classifierId:375,hours:'6'}));
const rows=[{...row,vehicleId:509,facts:7,hours:'63'}];
const rawRows=[...rows,{...rows[0],branch:branches[1],facts:1,hours:'6'}];
const controls=(rr:typeof rows)=>branches.map(branch=>({branch,facts:rr.filter(x=>x.branch===branch).reduce((a,r)=>a+r.facts,0),hours:String(rr.filter(x=>x.branch===branch).reduce((a,r)=>a+Number(r.hours),0))}));
const v2={...sample,schema:'lucas.hours.v2',competence:'2026-08',rows,controls:controls(rows),rawRows,rawControls:controls(rawRows),adjustments:[{ruleId:'JR-202608-509-501-408076-64824',reason:'PROVISIONAL_MANAGEMENT_SINGLE_COUNT_NOT_PROVEN_DUPLICATE',factsNotCounted:1,hoursNotCounted:'6',origins}]};
it('conta só o frete do par, mantém o bruto e não aceita mudanças em outros documentos/veículos',async()=>{
  const edition=parseProductiveHours(v2,now);
  expect(edition.rows[0].hours).toBe('63.000000');
  const db:any={usinaSyncRun:{findFirst:async()=>({scopeMetadata:edition.meta})}};
  const read=await readProductiveHours(db,new Date('2026-08-01'));
  expect(read.get('509')).toBe(63);expect(read.adjustments.get('509')?.freight).toBe('94170');
  for(const patch of [{schema:'lucas.hours.v1'}, {competence:'2026-09'}, {rawControls:v2.controls}, {rows:rawRows,controls:v2.rawControls},
    {adjustments:[{...v2.adjustments[0],origins:origins.map(x=>({...x,workId:502}))}]},
    {rawRows:[rows[0],{...rawRows[1],vehicleId:510}]}])expect(()=>parseProductiveHours({...v2,...patch},now)).toThrow();
  Object.assign(edition.meta,{auditHash:'bad'});expect((await readProductiveHours(db,new Date('2026-08-01'))).size).toBe(0);
});
