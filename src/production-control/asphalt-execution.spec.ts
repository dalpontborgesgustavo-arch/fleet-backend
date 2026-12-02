import { asphaltExecution } from './asphalt-execution';
import {teamWeeks} from './asphalt-team-week';
import {civilEntry} from './civil-crew.controller';
import {assertProductionWrite} from './production-control.access';
const base={date:'2026-12-01',teamId:'ramon'};
const ticket={...base,key:'1001',workCode:null,quantityTon:'30'};
const p={...base,id:'p1',line:{id:'a',workName:'Obra A',workCode:null,municipality:'Içara'},adjustedTon:null as string|null};
const p2={...p,id:'p2',line:{...p.line,id:'b'}};
it('atribui a pesagem da equipe à única obra e preserva a fonte no ajuste inclusive zero',()=>{
  for(const qty of [null,'25','0']){
    const {allocated,effective}=asphaltExecution([ticket],[{...p,adjustedTon:qty}]);
    expect(allocated[0]).toMatchObject({quantityTon:'30',lineId:'a'});
    expect(teamWeeks(effective)[0].tons).toBe(Number(qty??30).toFixed(6));
  }
});
it('não soma massa sem destino ao remanejamento e aponta quando falta a segunda obra',()=>{
  const result=asphaltExecution([ticket],[{...p,adjustedTon:'10'},p2]);
  expect(result.pending.has(p2.id)).toBe(true);
  const moved=asphaltExecution([ticket],[{...p,adjustedTon:'10'},{...p2,adjustedTon:'18'}]);
  expect(teamWeeks(moved.effective)[0].tons).toBe('28.000000');
  expect(moved.pending.size).toBe(0);
});
it('isola Guilherme do controle geral e restringe os serviços civis',()=>{
  expect(()=>assertProductionWrite({sub:'b6f0e261-d8c8-4d0f-b1ee-f9ec0597e7d5',role:'administrativo_producao'})).toThrow();
  const entry={date:'2026-12-01',service:'SARJETA',workName:' Obra Á ',quantity:'100'};
  expect(civilEntry(entry)).toMatchObject({workKey:'OBRA A',quantity:'100'});
  expect(()=>civilEntry({...entry,service:'ASFALTO'})).toThrow();
});
