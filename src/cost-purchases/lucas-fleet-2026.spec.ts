import { operatedDuringMonth, tractorTank } from './lucas-fleet-roster.controller';
import { monthlyWorkforceKind, parseMonthlyLaborAssignments } from '../checklist/monthly-workforce.rules';
const start=new Date('2026-01-01T00:00:00Z'), end=new Date('2026-02-01T00:00:00Z');
describe('composição mensal Lucas 2026',()=>{
  it('conta saída no meio do mês, mas não na competência seguinte',()=>{
    const event={previousStatus:'S',currentStatus:'N',changedAt:new Date('2026-01-12'),effectiveEndAt:null,source:null};
    expect(operatedDuringMonth([event],start,end)).toBe(true);
    expect(operatedDuringMonth([event],end,new Date('2026-03-01'))).toBe(false);
  });
  it('tanque não é caminhão e empresa desconhecida não vira JR',()=>{
    expect(tractorTank('TANQUE PIPA 5.000 L',null,'Pedra Forte')).toBe('TRATOR AGRICOLA PF');
    expect(tractorTank('TANQUE PIPA 5000 L',null,'JR Construções')).toBe('TRATORES AGRICOLAS');
    expect(tractorTank('TANQUE PIPA',null,null)).toBe('SEM EMPRESA CONFIRMADA');
    expect(tractorTank('TANQUE PIPA 5.000 L',null,'JR Construções','95')).toBe('SEM EMPRESA CONFIRMADA');
    expect(tractorTank('CAMINHÃO PIPA',null,'JR')).toBeNull();
  });
  it('equipe extra de concreto aceita pedreiro, mas o operador principal continua no checklist',()=>{
    const team=[{role:'MASON',employeeKey:'1-12'}];
    expect(parseMonthlyLaborAssignments(team,'PAVIMENTADORA DE CONCRETO','2026-09')).toEqual(team);
    expect(()=>parseMonthlyLaborAssignments(team,'PAVIMENTADORA DE CONCRETO','2025-12')).toThrow();
    expect(monthlyWorkforceKind('ESPARGIDORES','2026-01')).toBe('ESPARGIDOR');
  });
});
