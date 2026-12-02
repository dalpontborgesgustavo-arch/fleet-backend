// One official cost fact per closed month. No payroll details are logged or stored.
'use strict';
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const FIRST = '2026-11'; // The verified historical backfill ends in October.
const company = 'JR_CONSTRUCOES';
const unit = 'USINA_ASFALTO_ICARA';
function period(month) {
  const [y,m] = month.split('-').map(Number);
  return [month+'-01',new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)];
}
function aggregate(rows, month, Decimal) {
  if (!Array.isArray(rows)) throw Error('Contrato invalido da 0036');
  let eligible = 0, total = new Decimal(0);
  for (const r of rows) {
    if (String(r.DT_COMPETENCIA).slice(0,7)!==month) continue;
    if (r.COD_COLIGADA == null || !['1','0'].includes(String(r.ENTRA_MO_USINA))) throw Error('Classificacao ausente na 0036');
    if (String(r.COD_COLIGADA)!=='1' || String(r.ENTRA_MO_USINA)!=='1') continue;
    if (r.VL_MO_USINA == null || r.VL_MO_USINA==='') throw Error('Valor ausente na 0036');
    const v = new Decimal(r.VL_MO_USINA);
    if (!v.isFinite()) throw Error('Valor invalido na 0036');
    total = total.plus(v); eligible++;
  }
  return eligible ? total.toFixed(6) : null;
}
async function readSource() {
  const url = new URL(process.env.TOTVS_RM_BASE_URL.replace(/\/$/,'')+'/api/framework/v1/consultaSQLServer/RealizaConsulta/IND.BI.0036/0/P/');
  const {TOTVS_RM_USERNAME:user,TOTVS_RM_PASSWORD:pass}=process.env;
  if(url.protocol!=='https:' || !user || !pass) throw Error('Configuracao RM indisponivel');
  const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(60000),headers:{Accept:'application/json',Authorization:'Basic '+Buffer.from(user+':'+pass).toString('base64')}});
  if(!response.ok) throw Error('RM HTTP '+response.status);
  const chunks=[]; let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    if(size>32*1024*1024) throw Error('Resposta RM fora do limite');
    chunks.push(chunk);
  }
  let body;
  try {body=JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {throw Error('JSON invalido da 0036');}
  return Array.isArray(body)?body:body?.data;
}
async function main() {
  const app=createRequire(resolve(process.cwd(),'package.json'));
  app('dotenv').config();
  const {Prisma,PrismaClient}=app('@prisma/client');
  const {UsinaOperationalCostSyncService}=app('./dist/src/aethos-integration/usina-operational-cost-sync.service');
  const db=new PrismaClient();
  try {
    const now=new Date(); const fm=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'America/Sao_Paulo'}).format(now);
    let source;
    for(let d=new Date(FIRST+'-01T00:00:00Z'); d.toISOString().slice(0,7)<fm; d.setUTCMonth(d.getUTCMonth()+1)) {
      const k=d.toISOString().slice(0,7),[from,to]=period(k);
      const present=await db.usinaOperationalCostFact.count({where:{companyId:company,unitId:unit,dataset:'LABOR_COSTS',competence:new Date(from)}});
      if(present) continue; // Never overwrite a previous import or an intentional deactivation.
      const covered=await db.usinaSyncRun.findFirst({where:{dataset:'FLEET_MAINTENANCE_LABOR_ALLOCATIONS',scopeCompanyId:company,scopeUnitId:unit,status:'COMPLETED',acceptedCount:{gt:0},scopeDateFrom:{lte:new Date(from)},scopeDateTo:{gte:new Date(to)}},select:{id:true}});
      if(!covered) {console.log(k,'aguardando referencia mensal 0035');continue;}
      source??=await readSource();
      const amount=aggregate(source,k,Prisma.Decimal);
      if(amount===null) {console.log(k,'aguardando folha 0036');continue;}
      const stamp=now.toISOString();
      const r=await new UsinaOperationalCostSyncService(db).sync({dataset:'LABOR_COSTS',syncMode:'incremental',syncRunId:'usina-0036-mensal-'+k+'-'+stamp,generatedAt:stamp,batchNumber:1,isLastBatch:true,scope:{company,unit,dateFrom:from,dateTo:to},rows:[{active:true,sourceExtractedAt:stamp,DT_COMPETENCIA:from,VL_MO_USINA:amount,limitationNote:'PFRATEIOFIXO atual nao possui historico por competencia; valores agregados sem dados pessoais.'}]});
      if(!r.ok || !r.finalized || r.accepted!==1 || r.rejected || r.deactivated) throw Error('Falha de conciliacao '+k);
      console.log(k,'competencia importada');
    }
  } finally {await db.$disconnect();}
}
module.exports={period,aggregate};
if(require.main===module) main().catch(e=>{console.error('Falha 0036:',e.name, /^((RM HTTP|Configuracao RM|Resposta RM|Falha de conciliacao|Classificacao ausente|Valor ausente|Valor invalido|JSON invalido|Contrato invalido).*)$/.test(e.message)?e.message:'consulte a integracao');process.exitCode=1;});
