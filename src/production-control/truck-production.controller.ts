import { Prisma } from '@prisma/client';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { JwtGuard } from '../auth/jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import type { ProductionActor } from './production-control.access';
import { requiredText } from './production-control.rules';
import { truckAccess, truckScope, tripUpdates } from './truck-production.rules';

const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );
const truckFields = (scope: ReturnType<typeof truckScope>) =>
  ({
    id: true,
    plate: true,
    fleet: true,
    model: true,
    active: true,
    tipoFrota: true,
    truckProduction: {
      where: scope.where,
      select: {
        period: true,
        start: true,
        quantity: true,
        justification: true,
        updatedAt: true,
      },
      orderBy: [{ period: 'asc' as const }, { start: 'asc' as const }],
    },
  }) satisfies Prisma.VehicleSelect;
type Truck = {
  id: string;
  plate: string;
  fleet: string | null;
  model: string | null;
  active: boolean;
  tipoFrota: string;
  truckProduction: {
    period: string;
    start: Date;
    quantity: number;
    justification: string | null;
    updatedAt: Date;
  }[];
};
function view({ truckProduction, active, tipoFrota, ...vehicle }: Truck) {
  return {
    ...vehicle,
    active: active && tipoFrota === 'Caminhões',
    version: createHash('sha256')
      .update(JSON.stringify(truckProduction))
      .digest('hex'),
    rows: truckProduction.map(({ period, start, quantity, justification }) => ({
      period,
      start: start.toISOString().slice(0, 10),
      quantity,
      justification,
    })),
  };
}

@UseGuards(JwtGuard)
@Controller('production-control/trucks')
export class TruckProductionController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async list(
    @Req() req: { user?: ProductionActor },
    @Query('competence') competence: string,
  ) {
    truckAccess(req.user);
    const scope = truckScope(competence);
    const vehicles = await this.db.vehicle.findMany({
      where: {
        OR: [
          { tipoFrota: 'Caminhões', active: true },
          {
            truckProduction: {
              some: {
                start: {
                  gte: new Date(scope.first),
                  lte: new Date(scope.last),
                },
              },
            },
          },
        ],
      },
      select: truckFields(scope),
    });
    return {
      today: today(),
      trucks: vehicles.map(view).sort(
        (a, b) =>
          (a.fleet ?? '').localeCompare(b.fleet ?? '', 'pt-BR', {
            numeric: true,
          }) || a.plate.localeCompare(b.plate),
      ),
    };
  }

  @Put()
  async save(
    @Req() req: { user?: ProductionActor },
    @Body() body: Record<string, unknown>,
  ) {
    const updatedBy = truckAccess(req.user);
    const scope = truckScope(body?.competence);
    const vehicleId = requiredText(body?.vehicleId, 'Caminhão');
    const select = truckFields(scope);
    const conflict = () =>
      new ConflictException(
        'Os lançamentos deste caminhão mudaram. Atualize a tela e confira antes de salvar.',
      );
    try {
      return await this.db.$transaction(
        async (tx) => {
          const vehicle = await tx.vehicle.findUnique({
            where: { id: vehicleId },
            select,
          });
          if (!vehicle || !vehicle.active || vehicle.tipoFrota !== 'Caminhões')
            throw new BadRequestException('Selecione um caminhão ativo.');
          const current = view(vehicle);
          if (body.version !== current.version) throw conflict();
          const date = today();
          const changes = tripUpdates(scope, current.rows, body.changes, date);
          for (const change of changes) {
            const { period, quantity, justification } = change;
            const key = { vehicleId, period, start: new Date(change.start) };
            if (quantity === null) {
              await tx.truckProduction.deleteMany({ where: key });
            } else {
              const data = { quantity, justification, updatedBy };
              await tx.truckProduction.upsert({
                where: { vehicleId_period_start: key },
                create: { ...key, ...data },
                update: data,
              });
            }
          }
          const saved = await tx.vehicle.findUniqueOrThrow({
            where: { id: vehicleId },
            select,
          });
          return { today: date, truck: view(saved) };
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2002'].includes(error.code)
      )
        throw conflict();
      throw error;
    }
  }
}
