import { civilPeriod, civilWeeks } from './production-civil-week';
import { ProductionControlService } from './production-control.service';
describe('semanas civis de produção',()=>{
  it.each([['2026-11','2026-12','2026-11-30','2026-12-06'],['2026-12','2027-01','2026-12-28','2027-01-03']])('compartilha a mesma segunda em %s e %s',(a,b,start,end)=>{
    expect(civilWeeks(a)).toContainEqual(expect.objectContaining({start,end}));
    expect(civilWeeks(b)).toContainEqual(expect.objectContaining({start,end}));
    expect(civilPeriod(start,a).slot).toBe(civilPeriod(start,b).slot);
    expect(()=>civilPeriod(end,b)).toThrow();
  });
  it('não cria outra previsão nem altera a meta mensal ao salvar pelo outro mês',async()=>{
    const rows=[{id:'nov',competence:'2026-11',weeks:[]},{id:'dez',competence:'2026-12',weeks:[]}];
    const tx={productionControlLine:{findFirst:jest.fn().mockResolvedValue({...rows[1],workCode:'12',activity:'Base',unit:'t'}),findMany:jest.fn().mockResolvedValue(rows)},productionControlWeek:{upsert:jest.fn()},productionControlRevision:{create:jest.fn()}};
    const service=new ProductionControlService({$transaction:(fn:Function)=>fn(tx)} as never);
    await service.setCivilWeek('dez','2026-11-30',{weeklyPlanQuantity:'100'},'u');
    expect(tx.productionControlWeek.upsert.mock.calls[0][0]).toMatchObject({where:{lineId_weekIndex:{lineId:'nov',weekIndex:20261130}}});
    expect(tx.productionControlWeek.upsert.mock.calls[0][0].update).not.toHaveProperty('monthPlanQuantity');
    tx.productionControlLine.findMany.mockResolvedValue([...rows,rows[1]]);
    await expect(service.setCivilWeek('dez','2026-11-30',{weeklyPlanQuantity:'8'},'u')).rejects.toThrow('mesmo código');
  });
});
