import { ForbiddenException } from '@nestjs/common';

export const LUCAS_FIGUEIRA_ID = '74e73363-6194-4073-94b3-2b95531313d3';

export interface ProductionActor {
  sub?: string;
  role?: string | null;
  canManageProductionControl?: boolean;
}

export function assertProductionAccess(actor?: ProductionActor): string {
  if (
    !actor?.sub ||
    (actor.role !== 'admin' && actor.role !== 'administrativo_producao')
  ) {
    throw new ForbiddenException('Acesso restrito ao Controle de Produção.');
  }
  return actor.sub;
}

export function assertProductionWrite(actor?:ProductionActor) {
  const id=assertProductionAccess(actor);
  if(actor?.role==='administrativo_producao' && id==='b6f0e261-d8c8-4d0f-b1ee-f9ec0597e7d5')
    throw new ForbiddenException('Edição disponível somente em Asfalto por equipe.');
  return id;
}
