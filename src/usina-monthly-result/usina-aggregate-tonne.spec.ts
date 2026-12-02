import { calculateUsinaMaterialCostMonths, UsinaMaterialCostFactInput } from './usina-monthly-material-cost.calculator';
import { normalizeUsinaMaterialRows, normalizeUsinaMaterialEnvelope } from '../aethos-integration/usina-material-receipt-sync.rules';

const competence = new Date('2026-10-01');
const scope = { company:'JR_CONSTRUCOES', unit:'USINA_ASFALTO_ICARA', dateFrom:'2026-10-01',dateTo:'2026-10-31' };
const envelope = normalizeUsinaMaterialEnvelope({ dataset:'AGGREGATE_RECEIPTS',scope,generatedAt:'2026-11-01T15:00:00Z',syncMode:'incremental',syncRunId:'teste',batchNumber:1,isLastBatch:true,rows:[] });
const fact = (id:number, unit:string, q:number, cost:number):UsinaMaterialCostFactInput => ({
  dataset:'AGGREGATE_RECEIPTS', competence, aethosMaterialId:id, movementType:'ENTRY', quantityOriginal:q,
  quantityUnit:unit,quantityTon:unit==='TN'?q:null,materialAmount:cost,freightAmount:cost/2,
});
const prices=(facts:UsinaMaterialCostFactInput[])=>calculateUsinaMaterialCostMonths(2026,facts,[{
  dataset:'AGGREGATE_RECEIPTS',generatedAt:new Date('2026-11-02'),scopeDateFrom:competence,scopeDateTo:new Date('2026-10-31')
}],[],{111:2})[9].prices;
it('pondera tonelagem da mesma família, sem dividir valor de documentos TN pelo volume de outros documentos',()=>{
  const p=prices([fact(111,'M3',10,100),fact(17788,'TN',5,50)]).PEDRISCO;
  expect(p.materialUnitCost).toBe('6.000000');
  expect(p.freightUnitCost).toBe('3.000000');
  expect(p.materialUnitCostPerM3).toBe('10.000000');
  expect(p.freightUnitCostPerM3).toBe('5.000000');
});
it('não rotula uma tarifa TN como R$/m³ nem soma as famílias duas vezes',()=>{
  const p=prices([fact(17805,'TN',2,100),fact(17806,'TN',3,200),fact(17610,'TN',10,120)]);
  expect(p.PO_DE_PEDRA.materialUnitCost).toBe('60.000000');
  expect(p.PO_DE_PEDRA.receiptMaterialUnitCostPerM3).toBeNull();
  expect(p.BRITA_3_4.quantityTon).toBe('10.000000');
});
it('rejeita item novo sem unidade, unidade incompatível e item desconhecido',()=>{
  const row={DS_ITEM:'Pedrisco',ID_EMPRESA:1,ID_FORNECEDOR:3092,ID_ITEM:17788,ID_ENTRADA:123,ID_ENTRADAITEM:456,ID_TIPOFRETE:2568,FL_STATUS:'F',DT_EMISSAO:'2026-10-12',QT_ITEM:'5',VL_CUSTOITEM:'10',VL_FRETE:'15'};
  const ok=normalizeUsinaMaterialRows([{...row,SG_UNIDADEMEDIDA:'TN'}],envelope);
  expect(ok.rejected).toEqual([]);
  expect(ok.accepted[0].aethosMaterialId).toBe(17788);
  expect(ok.accepted[0].quantityTon?.toString()).toBe('5');
  expect(ok.accepted[0].materialAmount?.toString()).toBe('50');
  for(const id of [4556,4557]) expect(normalizeUsinaMaterialRows([{...row,SG_UNIDADEMEDIDA:'TN',ID_TIPOFRETE:id}],envelope).rejected).toEqual([]);
  for(const overrides of [{ID_FORNECEDOR:7},{ID_EMPRESA:2},{ID_TIPOFRETE:2262},{ID_ITEM:111,ID_TIPOFRETE:4556}])expect(normalizeUsinaMaterialRows([{...row,SG_UNIDADEMEDIDA:'TN',...overrides}],envelope).rejected).toHaveLength(1);
  for(const r of [{...row,SG_UNIDADEMEDIDA:'M3'},row,{...row,ID_ITEM:999999,SG_UNIDADEMEDIDA:'TN'}])expect(normalizeUsinaMaterialRows([r],envelope).rejected).toHaveLength(1);
});
