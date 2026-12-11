import { ForbiddenException } from '@nestjs/common';
import { assertCivilCrewAccess, CivilCrewController } from './civil-crew.controller';
import { assertProductionWrite } from './production-control.access';

const user = { sub: '74e73363-6194-4073-94b3-2b95531313d3', role: 'administrativo_producao' };
const previousUser = { sub: 'a4886a7e-8862-408e-bd98-ad2ab9e48060', role: 'licitacao_gestor' };
test('grant is individual and civil-only', () => {
  expect(assertCivilCrewAccess({user})).toBe(user.sub);
  expect(assertCivilCrewAccess({user:{sub:'other',role:'admin'}})).toBe('other');
  for(const actor of [undefined, previousUser, {...user,sub:'other'}, {...user,role:'motorista'}])
    expect(()=>assertCivilCrewAccess({user:actor})).toThrow(ForbiddenException);
  expect(assertProductionWrite(user)).toBe(user.sub);
  expect(()=>assertProductionWrite(previousUser)).toThrow(ForbiddenException);
});
test('individual grant allows reading and saving a civil forecast under own identity', async () => {
  const upsert=jest.fn(),findMany=jest.fn().mockResolvedValue([]);
  const controller=new CivilCrewController({civilCrewPlan:{upsert},civilCrewDay:{findMany}} as never);
  await controller.list({user},'2026-12');
  expect(findMany).toHaveBeenCalled();
  await controller.plan({user},{period:'MONTH',start:'2026-12-01',service:'SARJETA',quantity:'30'});
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({update:expect.objectContaining({updatedBy:user.sub})}));
});
