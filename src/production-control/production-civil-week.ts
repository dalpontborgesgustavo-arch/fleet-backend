import { BadRequestException } from '@nestjs/common';

const DAY = 86400000;
export const calendarCutover = '2026-11';
const iso = (t:number) => new Date(t).toISOString().slice(0,10);
export function civilWeeks(month:string) {
  const [y,m] = month.split('-').map(Number);
  const first = Date.UTC(y,m-1,1), stop = Date.UTC(y,m,1);
  const monday = first - (new Date(first).getUTCDay()+6)%7*DAY;
  const weeks:{index:number;start:string;end:string}[]=[];
  for(let t=monday;t<stop;t+=7*DAY) weeks.push({index:weeks.length,start:iso(t),end:iso(t+6*DAY)});
  return weeks;
}
// Legacy indices are month-local (0..5). Civil slots persist the ISO Monday as YYYYMMDD.
export function civilPeriod(date:string,month:string) {
  const week=civilWeeks(month).find(w=>w.start===date);
  if(!week || week.end.slice(0,7)<calendarCutover) throw new BadRequestException('Selecione uma semana de segunda a domingo disponível neste serviço.');
  return {...week,slot:Number(date.replace(/-/g,'')),months:[...new Set([date.slice(0,7),week.end.slice(0,7)])]};
}
