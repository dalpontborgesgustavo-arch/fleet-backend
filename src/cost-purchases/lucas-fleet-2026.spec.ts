import { operatedDuringMonth, tractorTank } from './lucas-fleet-roster.controller';
import { monthlyWorkforceKind, parseMonthlyLaborAssignments } from '../checklist/monthly-workforce.rules';
const start=new Date('2026-01-01T00:00:00Z'), end=new Date('2026-02-01T00:00:00Z');
describe('composição mensal Lucas 2026',()=>{
  it('conta saída no meio do mês, mas não na competência seguinte',()=>{
    const event={previousStatus:'S',currentStatus:'N',changedAt:new Date('2026-01-12'),effectiveEndAt:null,source:null};
    expect(operatedDuringMonth([event],start,end)).toBe(true);
    expect(operatedDuringMonth([event],end,new Date('2026-03-01'))).toBe(false);
  });
  it('agrupa 06 e 95 no trator 69, sem tanque no 168 da Pedra Forte nem confusão com caminhão-pipa',()=>{
    const group=(fleet:string,id:string,c='2026-01',name='TANQUE PIPA 5.000 L')=>tractorTank(c,name,null,fleet,id);
    expect(group('06','510')).toMatchObject({group:'TRATORES AGRICOLAS',tractorFleet:'69'});
    for (const month of ['2026-01','2026-09','2026-12']) {
      expect(group('95','567',month)).toMatchObject({group:'TRATORES AGRICOLAS',tractorFleet:'69'});
    }
    expect(group('95','510')).toMatchObject({group:'SEM EMPRESA CONFIRMADA',tractorFleet:null});
    expect(group('95','567','2025-12')).toBeNull();
    expect(group('6','510','2026-09','CAMINHÃO PIPA')).toBeNull();
  });
  it('equipe extra de concreto aceita pedreiro, mas o operador principal continua no checklist',()=>{
    const team=[{role:'MASON',employeeKey:'1-12'}];
    expect(parseMonthlyLaborAssignments(team,'PAVIMENTADORA DE CONCRETO','2026-09')).toEqual(team);
    expect(()=>parseMonthlyLaborAssignments(team,'PAVIMENTADORA DE CONCRETO','2025-12')).toThrow();
    expect(monthlyWorkforceKind('ESPARGIDORES','2026-01')).toBe('ESPARGIDOR');
  });
});
