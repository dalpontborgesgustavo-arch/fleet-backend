import type { AsphaltTicket } from './asphalt-day.actual';
type Plan={id:string;date:string;teamId:string;line:{id:string;workName:string;workCode:string|null;municipality:string|null};adjustedTon:string|null};
// A sole planned destination can receive that team's unassigned weights. Never
// guess the split on a multi-work day. Preserve raw tickets for the audit/selector.
export function asphaltExecution(raw:AsphaltTicket[],plans:Plan[]){
  const key=(date:string,team:string|null)=>JSON.stringify([date,team]);
  const groups=new Map<string,Plan[]>();
  for(const p of plans){const k=key(p.date,p.teamId);groups.set(k,[...(groups.get(k)??[]),p])}
  const pending=new Set<string>();
  const allocated=raw.map(t=>{
    const group=groups.get(key(t.date,t.teamId))??[];
    const p=t.lineId?group.find(p=>p.line.id===t.lineId):group.length===1?group[0]:undefined;
    if(!p&&group.length>1&&group.some(p=>p.adjustedTon!==null)&&group.some(p=>p.adjustedTon===null))
      group.filter(p=>p.adjustedTon===null).forEach(p=>pending.add(p.id));
    return p?{...t,lineId:p.line.id,workName:p.line.workName,workCode:p.line.workCode,municipality:p.line.municipality}:t;
  });
  const effective=allocated.filter(t=>{
    const group=groups.get(key(t.date,t.teamId))??[];
    if(!group.some(p=>p.adjustedTon!==null))return true;
    return !!t.lineId&&!group.some(p=>p.line.id===t.lineId&&p.adjustedTon!==null);
  });
  for(const p of plans)if(p.adjustedTon!==null)effective.push({key:'ajuste:'+p.id,date:p.date,teamId:p.teamId,lineId:p.line.id,workCode:p.line.workCode,workName:p.line.workName,municipality:p.line.municipality,quantityTon:p.adjustedTon});
  return {allocated,effective,pending};
}
