import { ChecklistService } from './checklist.service';
import {localAssigneeId,localAssigneeKey} from './monthly-local-assignee';
describe('vínculo manual do checklist mensal',()=>{
  const user = {findUnique:jest.fn().mockResolvedValue({id:'inspector',role:'admin',active:true}),findFirst:jest.fn()};
  const snapshots = {findMany:jest.fn().mockResolvedValue([])};
  const svc = new ChecklistService({user,totvsEmployeeSnapshot:snapshots} as never,{} as never,{} as never);
  const dto={driverEmployeeKey:localAssigneeKey,responsibleEmployeeKey:localAssigneeKey};
  it('lista separado da folha, resolve os dois papéis e revalida mesmo após listar',async()=>{
    user.findFirst.mockResolvedValue({id:localAssigneeId});
    const list=()=>svc.findMonthlyWorkforce({sub:'inspector'},'2026-12','clenio');
    expect(await list()).toMatchObject({employees:[],localAssignees:[{displayName:'Clênio',employeeKey:localAssigneeKey}]});
    const resolve=()=>svc['resolveMonthlyWorkforce'](dto as never,null,{month:12,year:2026});
    expect(await resolve()).toMatchObject({...dto,driverName:'Clênio',responsibleName:'Clênio'});
    expect(user.findFirst).toHaveBeenCalledWith({where:{id:localAssigneeId,active:true},select:{id:true}});
    user.findFirst.mockResolvedValue(null);
    expect((await list()).localAssignees).toEqual([]);
    await expect(resolve()).rejects.toThrow('não está mais disponível');
  });
});
