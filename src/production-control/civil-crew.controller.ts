import { BadRequestException, Body, Controller, ForbiddenException, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import { parseCompetence,parseDateInMonth,parseQuantity,requiredText,optionalText } from './production-control.rules';
import type { ProductionActor } from './production-control.access';
export function assertCivilCrewAccess(req:{user?:ProductionActor}){
  const individual = req.user?.role === 'administrativo_producao' && req.user.sub === '74e73363-6194-4073-94b3-2b95531313d3';
  if(!req.user?.sub || (req.user.role !== 'admin' && !individual)) throw new ForbiddenException();
  return req.user.sub;
}
export function civilEntry(body:Record<string,unknown>){
  if(!body||!['SARJETA','MEIO_FIO'].includes(String(body.service)))throw new BadRequestException('Selecione Sarjeta ou Meio-fio.');
  const date=parseDateInMonth(body.date,parseCompetence(String(body.date).slice(0,7)));
  const workName=requiredText(body.workName,'Obra',160).replace(/\s+/g,' ');
  const workKey=workName.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  return {date,service:String(body.service),workKey,workName,municipality:optionalText(body.municipality,100),quantity:parseQuantity(body.quantity,'Executado')!};
}
function civilDate(value:unknown){
  return parseDateInMonth(value,parseCompetence(String(value).slice(0,7)));
}
export function civilPlan(body:Record<string,unknown>){
  const period=body?.period,service=String(body?.service),value=String(body?.start);
  // The first supported month starts mid-week on 01/10.
  const start=period==='WEEK'&&value==='2026-09-28'?new Date(value+'T00:00:00Z'):civilDate(value);
  if(!['SARJETA','MEIO_FIO'].includes(service)||
    !(period==='WEEK'&&start.getUTCDay()===1||period==='MONTH'&&start.getUTCDate()===1))
    throw new BadRequestException('Serviço ou início do período inválido.');
  return {period,start,service,quantity:parseQuantity(body.quantity,'Previsão',true)};
}
export function civilStop(body:Record<string,unknown>){
  const date=civilDate(body?.date),reason=String(body.reason);
  if(!['CHUVA','EQUIPAMENTO','MAO_DE_OBRA','OUTROS'].includes(reason))throw new BadRequestException('Selecione o motivo.');
  return {date,reason,details:requiredText(body.details,'Detalhes',500)};
}
@Controller('production-control/civil-crew')
@UseGuards(JwtGuard)
export class CivilCrewController {
  constructor(private readonly db:PrismaService){}
  @Get()
  async list(@Req() req:{user?:ProductionActor},@Query('competence') input:string){
    assertCivilCrewAccess(req);const from=new Date(parseCompetence(input)+'-01T00:00:00Z');
    const to=new Date(from);to.setUTCMonth(to.getUTCMonth()+1);
    return this.db.civilCrewDay.findMany({where:{date:{gte:from,lt:to}},orderBy:[{date:'asc'},{workName:'asc'},{service:'asc'}]});
  }
  @Put()
  async put(@Req() req:{user?:ProductionActor},@Body() body:Record<string,unknown>){
    const updatedBy=assertCivilCrewAccess(req),r=civilEntry(body),{date,service,workKey,...v}=r;
    return this.db.$transaction(async tx=>{
      const row=await tx.civilCrewDay.upsert({where:{date_service_workKey:{date,service,workKey}},create:{...r,updatedBy},update:{...v,updatedBy}});
      if(Number(r.quantity)>0)await tx.civilCrewStoppage.deleteMany({where:{date}});
      else if(!await tx.civilCrewDay.count({where:{date,quantity:{gt:0}}})){
        const {reason,details}=civilStop(body);
        await tx.civilCrewStoppage.upsert({where:{date},create:{date,reason,details,updatedBy},update:{reason,details,updatedBy}});
      }
      return row;
    },{isolationLevel:'Serializable'});
  }
  @Get('workspace')
  async workspace(@Req() req:{user?:ProductionActor},@Query('competence') input:string){
    assertCivilCrewAccess(req);const from=civilDate(parseCompetence(input)+'-01'),to=new Date(from),monday=new Date(from);
    to.setUTCMonth(to.getUTCMonth()+1);monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    const [entries,stops,plans]=await this.db.$transaction([
      this.db.civilCrewDay.findMany({where:{date:{gte:from,lt:to}},orderBy:[{date:'asc'},{workName:'asc'}]}),
      this.db.civilCrewStoppage.findMany({where:{date:{gte:from,lt:to}}}),
      this.db.civilCrewPlan.findMany({where:{OR:[{period:'MONTH',start:from},{period:'WEEK',start:{gte:monday,lt:to}}]}})
    ],{isolationLevel:'RepeatableRead'});
    return {entries,stops,plans};
  }
  @Put('plan')
  async plan(@Req() req:{user?:ProductionActor},@Body() body:Record<string,unknown>){
    const updatedBy=assertCivilCrewAccess(req),{quantity,...key}=civilPlan(body);
    if(quantity===null){await this.db.civilCrewPlan.deleteMany({where:key});return {cleared:true};}
    return this.db.civilCrewPlan.upsert({where:{period_start_service:key},create:{...key,quantity,updatedBy},update:{quantity,updatedBy}});
  }
  @Put('stoppage')
  async stoppage(@Req() req:{user?:ProductionActor},@Body() body:Record<string,unknown>){
    const updatedBy=assertCivilCrewAccess(req),{date,reason,details}=civilStop(body);
    return this.db.$transaction(async tx=>{
      if(await tx.civilCrewDay.count({where:{date,quantity:{gt:0}}}))throw new BadRequestException('Já existe produção neste dia.');
      return tx.civilCrewStoppage.upsert({where:{date},create:{date,reason,details,updatedBy},update:{reason,details,updatedBy}});
    },{isolationLevel:'Serializable'});
  }
}
