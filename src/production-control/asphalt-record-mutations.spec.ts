import {AsphaltDayController} from "./asphalt-day.controller";
const actor={user:{sub:"tester",role:"admin"}}, quality={user:{sub:"lab",role:"qualidade"}};
const date=new Date("2026-12-01T00:00:00Z"), stamp=new Date("2026-12-01T18:00:00Z");
const input={id:"saved",version:stamp.toISOString(),teamId:"a",date:"2026-12-01",manualWorkName:"Destino B",origin:"EXTERNA",plantName:"Gaspar",plannedTon:"200",externalTon:"220"};
function fixture(overrides={}){
  const old={id:"saved",workKey:"MANUAL:DESTINO A",date,productionAt:stamp,teamId:"a",plantKey:"EXT:GASPAR",_count:{destinations:0},laboratoryAt:null,laboratory:null,...overrides};
  const table={findUnique:jest.fn().mockImplementation(({where})=>where.id?old:null),update:jest.fn(),delete:jest.fn()};
  const tx={asphaltProductionDay:table},service=new AsphaltDayController({usinaAsphaltTeamVersion:{count:async()=>1},$transaction:(cb:any)=>cb(tx)} as any);
  return {table,service};
}
it("edita a mesma linha; excluir remove somente o lançamento escolhido",async()=>{
 const {service,table}=fixture();await service.plan(actor,input);expect(table.update).toHaveBeenCalledWith(expect.objectContaining({where:{id:"saved"},data:expect.objectContaining({workKey:"MANUAL:DESTINO B",externalTon:"220",adjustedTon:null})}));
 await service.remove(actor,"saved",input.version);expect(table.delete).toHaveBeenCalledWith({where:{id:"saved"}});
});
it.each([{laboratoryAt:stamp},{_count:{destinations:1}}])("protege ensaios e vínculos na mudança de obra ou exclusão",async guard=>{
 const {service,table}=fixture(guard);await expect(service.plan(actor,input)).rejects.toThrow(/vinculada/);await expect(service.remove(actor,"saved",input.version)).rejects.toThrow(/bloqueada/);
 expect(table.delete).not.toHaveBeenCalled();expect(table.update).not.toHaveBeenCalled();
});
it("rejeita edição antiga, destino duplicado e ação da Qualidade na produção",async()=>{
 const {service,table}=fixture();await expect(service.remove(actor,"saved",date.toISOString())).rejects.toThrow(/alterado/);await expect(service.remove(quality,"saved",input.version)).rejects.toThrow();
 table.findUnique.mockResolvedValueOnce({date,teamId:"a",productionAt:stamp,_count:{destinations:0}}).mockResolvedValueOnce({id:"other"});
 await expect(service.plan(actor,input)).rejects.toThrow(/Já existe/);expect(table.update).not.toHaveBeenCalled();
});
