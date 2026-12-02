import { BadRequestException, Body, Controller, ForbiddenException, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import { parseCompetence,parseDateInMonth,parseQuantity,requiredText,optionalText } from './production-control.rules';
import type { ProductionActor } from './production-control.access';
function admin(req:{user?:ProductionActor}){
  if(!req.user?.sub||req.user.role!=='admin')throw new ForbiddenException();
  return req.user.sub;
}
export function civilEntry(body:Record<string,unknown>){
  if(!body||!['SARJETA','MEIO_FIO'].includes(String(body.service)))throw new BadRequestException('Selecione Sarjeta ou Meio-fio.');
  const date=parseDateInMonth(body.date,parseCompetence(String(body.date).slice(0,7)));
  const workName=requiredText(body.workName,'Obra',160).replace(/\s+/g,' ');
  const workKey=workName.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  return {date,service:String(body.service),workKey,workName,municipality:optionalText(body.municipality,100),quantity:parseQuantity(body.quantity,'Executado')!};
}
@Controller('production-control/civil-crew')
@UseGuards(JwtGuard)
export class CivilCrewController {
  constructor(private readonly db:PrismaService){}
  @Get()
  async list(@Req() req:{user?:ProductionActor},@Query('competence') input:string){
    admin(req);const from=new Date(parseCompetence(input)+'-01T00:00:00Z');
    const to=new Date(from);to.setUTCMonth(to.getUTCMonth()+1);
    return this.db.civilCrewDay.findMany({where:{date:{gte:from,lt:to}},orderBy:[{date:'asc'},{workName:'asc'},{service:'asc'}]});
  }
  @Put()
  async put(@Req() req:{user?:ProductionActor},@Body() body:Record<string,unknown>){
    const updatedBy=admin(req),r=civilEntry(body),{date,service,workKey,...v}=r;
    return this.db.civilCrewDay.upsert({where:{date_service_workKey:{date,service,workKey}},create:{...r,updatedBy},update:{...v,updatedBy}});
  }
}
