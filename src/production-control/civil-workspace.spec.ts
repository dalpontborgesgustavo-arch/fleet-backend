import {civilPlan,civilStop,CivilCrewController} from './civil-crew.controller';
describe('equipe civil',()=>{
  const plan={period:'WEEK',start:'2026-11-30',service:'SARJETA',quantity:'80'};
  it('separa a semana seg-dom da meta única do mês',()=>{
    expect(civilPlan(plan).start.toISOString().slice(0,10)).toBe('2026-11-30');
    expect(()=>civilPlan({...plan,start:'2026-12-01'})).toThrow();
    expect(civilPlan({...plan,period:'MONTH',start:'2026-12-01',quantity:null}).quantity).toBeNull();
    expect(()=>civilPlan({...plan,period:'MONTH'})).toThrow();
  });
  it('exige motivo e detalhe da parada, sem precisar de obra',()=>{
    const body={date:'2026-12-01',reason:'CHUVA',details:'Dia inteiro'};
    expect(civilStop(body).reason).toBe('CHUVA');
    expect(()=>civilStop({...body,details:''})).toThrow();
    expect(()=>civilStop({...body,reason:'DESCONHECIDO'})).toThrow();
  });
  it('não permite registrar parada sobre dia produtivo',async()=>{
    const tx={civilCrewDay:{count:async()=>1}};
    const ctrl=new CivilCrewController({$transaction:fn=>fn(tx)} as never);
    await expect(ctrl.stoppage({user:{sub:'example',role:'admin'}},{date:'2026-12-01',reason:'CHUVA',details:'Dia inteiro'})).rejects.toThrow('Já existe produção');
  });
});
