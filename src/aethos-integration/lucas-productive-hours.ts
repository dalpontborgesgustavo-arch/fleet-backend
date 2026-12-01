import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

const DATASET = 'LUCAS_FLEET_PRODUCTIVE_HOURS_V1';
const BRANCHES = ['FRETE','ENTRADASIMPLESFRETE','NFENTRADAFRETE'];
const TYPES = [375,1539,2355,2872,2873,371,1644];
const fail = (why:string):never => {throw new BadRequestException(why);};
const count = (n:unknown, min=0):number => typeof n==='number' && Number.isSafeInteger(n) && n>=min && n<=2147483647 ? n : fail('Contagem ou identificador invalido.');
const hours = (v:unknown) => typeof v==='string' && /^(0|[1-9]\d{0,8})(\.\d{1,6})?$/.test(v) ? new Prisma.Decimal(v) : fail('Horas devem ser decimais nao negativas em HR.');
function record(v:unknown):Record<string,unknown> {return v && typeof v==='object' && !Array.isArray(v) ? v as Record<string,unknown> : fail('Objeto esperado.');}
function branch(v:unknown) {return typeof v==='string' && BRANCHES.includes(v) ? v : fail('Ramo invalido.');}

function parseEdition(body:unknown, now=Date.now()) {
  const p=record(body), competence=String(p.competence);
  if(p.schema!=='lucas.hours.v1' || p.unit!=='HR' || !/^2026-(0[1-9]|1[0-2])$/.test(competence) ||
    !Array.isArray(p.companies) || p.companies.length!==2 || ![1,4].every(id=>(p.companies as unknown[]).includes(id))) fail('Contrato, empresas ou competencia invalidos.');
  const date=new Date(competence+'-01T00:00:00Z'), generatedAt=new Date(String(p.generatedAt));
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?Z$/.test(String(p.generatedAt)) || !Number.isFinite(+generatedAt) || +generatedAt<+date || +generatedAt>now+300000) fail('Data de captura invalida.');
  const input=Array.isArray(p.rows) && p.rows.length<=10000 ? p.rows:fail('Lista de horas invalida.');
  const checks=Array.isArray(p.controls) && p.controls.length===3 ? p.controls:fail('Exigem-se os tres controles independentes.');
  const seen=new Set<string>();
  const rows=input.map(value=>{
    const r=record(value), b=branch(r.branch), companyId=count(r.companyId,1), classifierId=count(r.classifierId,1), vehicleId=count(r.vehicleId,1), facts=count(r.facts,1);
    if(![1,4].includes(companyId)||!TYPES.includes(classifierId)) fail('Empresa ou tipo de frete nao autorizado.');
    const key=[b,companyId,vehicleId,classifierId].join(':');
    if(seen.has(key))fail('Chave duplicada.'); seen.add(key);
    return {branch:b,companyId,vehicleId,classifierId,facts,hours:hours(r.hours).toFixed(6)};
  }).sort((a,b)=>a.branch.localeCompare(b.branch)||a.companyId-b.companyId||a.vehicleId-b.vehicleId||a.classifierId-b.classifierId);
  const checked=new Set<string>();
  for(const item of checks) {
    const r=record(item), b=branch(r.branch), subset=rows.filter(r=>r.branch===b);
    if(checked.has(b)||count(r.facts)!==subset.reduce((s,x)=>s+x.facts,0)||!hours(r.hours).eq(subset.reduce((s,x)=>s.plus(x.hours),new Prisma.Decimal(0)))) fail('Controle independente divergente: '+b);
    checked.add(b);
  }
  const hash=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  return {date,competence,generatedAt,rows,hash};
}

const RULE = 'JR-202608-509-501-408076-64824';
const REASON = 'PROVISIONAL_MANAGEMENT_SINGLE_COUNT_NOT_PROVEN_DUPLICATE';
const pair = [
  {branch:'FRETE',nativeId:64824,documentNumber:'94170',serviceDate:'2026-08-11',counted:true},
  {branch:'ENTRADASIMPLESFRETE',nativeId:408076,documentNumber:'941631',serviceDate:'2026-08-05',counted:false},
].map(r=>({...r,companyId:1,vehicleId:509,fleet:69,workId:501,classifierId:375,hours:'6'}));
function canonical(x:unknown):string {
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
  if(x!==null && typeof x==='object')return '{'+Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
  return JSON.stringify(x);
}
const digest=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex');
export function parseProductiveHours(body:unknown,now=Date.now()) {
  const p=record(body);
  if(p.schema!=='lucas.hours.v2'){
    if(p.competence==='2026-08')fail('Agosto exige o lote conciliado v2.');
    const v=parseEdition(p,now);return {...v,meta:{schema:'lucas.hours.v1',hash:v.hash,rows:v.rows},auditHash:null};
  }
  if(p.competence!=='2026-08' || !Array.isArray(p.adjustments)||p.adjustments.length!==1)fail('Ajuste fora do escopo aprovado.');
  const item=record((p.adjustments as unknown[])[0]);
  if(item.ruleId!==RULE || item.reason!==REASON || item.factsNotCounted!==1 || !hours(item.hoursNotCounted).eq(6) || !Array.isArray(item.origins)||item.origins.length!==2)fail('Ajuste sem evidência.');
  for(const expected of pair){
    const origin=(item.origins as unknown[]).map(record).find(o=>o.branch===expected.branch);
    if(!origin || Object.entries(expected).some(([k,v])=>origin[k]!==v))fail('Documentos divergentes do ajuste aprovado.');
  }
  const net=parseEdition({...p,schema:'lucas.hours.v1'},now);
  const raw=parseEdition({...p,schema:'lucas.hours.v1',rows:p.rawRows,controls:p.rawControls},now);
  const matches=(r:typeof raw.rows[number])=>r.companyId===1&&r.vehicleId===509&&r.classifierId===375;
  if(!raw.rows.some(r=>matches(r)&&r.branch==='FRETE'&&hours(r.hours).gte(6)) ||
     !raw.rows.some(r=>matches(r)&&r.branch==='ENTRADASIMPLESFRETE'&&hours(r.hours).gte(6)))fail('Par ausente no bruto.');
  const expected=raw.rows.flatMap(r=>{
    if(!matches(r)||r.branch!=='ENTRADASIMPLESFRETE')return [r];
    const remaining=hours(r.hours).minus(6);
    if(r.facts===1 && !remaining.isZero())fail('Saldo sem fato.');
    return r.facts===1?[]:[{...r,facts:r.facts-1,hours:remaining.toFixed(6)}];
  });
  if(canonical(expected)!==canonical(net.rows))fail('Delta fora do único lançamento aprovado.');
  const controls=(rows:typeof net.rows)=>BRANCHES.map(branch=>{const rr=rows.filter(r=>r.branch===branch);return {branch,facts:rr.reduce((a,r)=>a+r.facts,0),hours:rr.reduce((a,r)=>a.plus(r.hours),new Prisma.Decimal(0)).toFixed(6)};});
  const audit={rawRows:raw.rows,rawControls:controls(raw.rows),controls:controls(net.rows),adjustments:[{ruleId:RULE,reason:REASON,factsNotCounted:1,hoursNotCounted:'6',origins:pair}]};
  const auditHash=digest(audit);
  return {...net,meta:{schema:'lucas.hours.v2',hash:net.hash,rows:net.rows,audit,auditHash},auditHash};
}
class HoursByVehicle extends Map<string,number>{
  adjustments=new Map<string,{work:number;hours:number;freight:string;entry:string}>();
}

@Injectable()
export class LucasProductiveHoursService {
  constructor(private readonly prisma:PrismaService){}
  async sync(body:unknown) {
    const p=parseProductiveHours(body);
    // Immutable atomic monthly edition. An incomplete import never replaces a read model.
    const key=p.competence+':'+p.generatedAt.toISOString();
    const receipt=await this.prisma.usinaSyncRun.upsert({
      where:{dataset_syncRunId:{dataset:DATASET,syncRunId:key}},update:{},
      create:{dataset:DATASET,syncRunId:key,syncMode:'month',generatedAt:p.generatedAt,
        scopeCompanyId:'JR_1_4',scopeUnitId:'FROTA',scopeDateFrom:p.date,
        scopeDateTo:new Date(Date.UTC(2026,p.date.getUTCMonth()+1,0)),status:'COMPLETED',
        receivedCount:p.rows.length,acceptedCount:p.rows.length,completedAt:new Date(),
        scopeMetadata:p.meta as Prisma.InputJsonValue},
      select:{scopeMetadata:true}
    });
    const saved=receipt.scopeMetadata as {hash?:string;auditHash?:string};
    if(saved?.hash!==p.hash || (saved.auditHash??null)!==p.auditHash) throw new ConflictException('Captura reutilizada com valores diferentes.');
    return {competence:p.competence,generatedAt:p.generatedAt,rows:p.rows.length,hash:p.hash};
  }
}

export async function readProductiveHours(db:PrismaService, date:Date) {
  const result=new HoursByVehicle();
  if(date.getUTCFullYear()!==2026)return result;
  const snap=await db.usinaSyncRun.findFirst({where:{dataset:DATASET,scopeDateFrom:date,status:'COMPLETED',rejectedCount:0},orderBy:{generatedAt:'desc'},select:{scopeMetadata:true}});
  if(!snap)return result;
  const meta=snap.scopeMetadata as unknown as {hash:string;rows:{vehicleId:number,hours:string}[]};
  if(!Array.isArray(meta?.rows)||createHash('sha256').update(JSON.stringify(meta.rows.map((r:any)=>({branch:r.branch,companyId:r.companyId,vehicleId:r.vehicleId,classifierId:r.classifierId,facts:r.facts,hours:r.hours})))).digest('hex')!==meta.hash)return result;
  const extra=snap.scopeMetadata as unknown as {schema:string;auditHash?:string;audit?:{adjustments?:{ruleId:string}[]}};
  if(extra.schema==='lucas.hours.v2'){
    if(!extra.audit || digest(extra.audit)!==extra.auditHash || extra.audit.adjustments?.[0]?.ruleId!==RULE)return result;
    result.adjustments.set('509',{work:501,hours:6,freight:'94170',entry:'941631'});
  }
  for(const r of meta.rows){const id=String(r.vehicleId);result.set(id,Number(((result.get(id)??0)+Number(r.hours)).toFixed(6)));}
  return result;
}
