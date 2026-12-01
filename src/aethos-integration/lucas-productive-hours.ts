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

export function parseProductiveHours(body:unknown, now=Date.now()) {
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
        scopeMetadata:{schema:'lucas.hours.v1',hash:p.hash,rows:p.rows}},
      select:{scopeMetadata:true}
    });
    if((receipt.scopeMetadata as {hash?:string})?.hash!==p.hash) throw new ConflictException('Captura reutilizada com valores diferentes.');
    return {competence:p.competence,generatedAt:p.generatedAt,rows:p.rows.length,hash:p.hash};
  }
}

export async function readProductiveHours(db:PrismaService, date:Date) {
  const result=new Map<string,number>();
  if(date.getUTCFullYear()!==2026)return result;
  const snap=await db.usinaSyncRun.findFirst({where:{dataset:DATASET,scopeDateFrom:date,status:'COMPLETED',rejectedCount:0},orderBy:{generatedAt:'desc'},select:{scopeMetadata:true}});
  if(!snap)return result;
  const meta=snap.scopeMetadata as unknown as {hash:string;rows:{vehicleId:number,hours:string}[]};
  if(!Array.isArray(meta?.rows)||createHash('sha256').update(JSON.stringify(meta.rows.map((r:any)=>({branch:r.branch,companyId:r.companyId,vehicleId:r.vehicleId,classifierId:r.classifierId,facts:r.facts,hours:r.hours})))).digest('hex')!==meta.hash)return result;
  for(const r of meta.rows){const id=String(r.vehicleId);result.set(id,Number(((result.get(id)??0)+Number(r.hours)).toFixed(6)));}
  return result;
}
