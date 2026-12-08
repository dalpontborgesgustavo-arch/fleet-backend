import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { truckUser } from './truck-scope';
import { JwtGuard } from '../auth/jwt.guard';
import { BucketActivationCacheService } from './bucket-activation-cache.service';
import { BucketActivationsService } from './bucket-activations.service';

@UseGuards(JwtGuard)
@Controller('bucket-activations')
export class BucketActivationsController {
  constructor(
    private readonly service: BucketActivationsService,
    private readonly cacheService: BucketActivationCacheService,
  ) {}

  @Get('daily')
  @Header('Cache-Control', 'private, no-store')
  daily(
    @Req() req: any,
    @Query() query: Record<string, unknown>,
  ): Promise<unknown> {
    if (req.user?.sub === truckUser) return this.scopedDaily(req, query);
    return this.service.getDaily(query, req.user?.role);
  }

  @Get('cached-daily')
  @Header('Cache-Control', 'private, no-store')
  cachedDaily(
    @Req() req: any,
    @Query() query: Record<string, unknown>,
  ): Promise<unknown> {
    if (req.user?.sub === truckUser) return this.scopedDaily(req, query);
    return this.cacheService.getDaily(query, req.user?.role);
  }

  private assertTrucks(req: any) {
    if (
      req.user?.sub !== truckUser ||
      req.user.role !== 'financeiro' ||
      req.user.canAccessFleetTracking !== true ||
      req.user.canAccessBucketActivations !== true
    )
      throw new ForbiddenException();
  }
  private scopedDaily(req: any, query: Record<string, unknown>) {
    this.assertTrucks(req);
    return this.cacheService.getDaily(query, req.user.role, true);
  }
  @Get('truck-scope')
  @Header('Cache-Control', 'private, no-store')
  trucks(@Req() req: any) {
    this.assertTrucks(req);
    return this.cacheService.trucks();
  }

  @Get('address')
  address(
    @Req() req: any,
    @Query() query: Record<string, unknown>,
  ): Promise<unknown> {
    return this.service.resolveAddress(query, req.user?.role);
  }

  @Get('fleet')
  fleet(
    @Req() req: any,
    @Query() query: Record<string, unknown>,
  ): Promise<unknown> {
    if (req.user?.sub === truckUser) throw new ForbiddenException();
    // @ts-expect-error Rota legada já presente no runtime; implementar rastreamento em release separado.
    return this.service.getFleetTracking(query, req.user?.role);
  }

  @Get('video')
  video(
    @Req() req: any,
    @Query() query: Record<string, unknown>,
  ): Promise<unknown> {
    if (req.user?.sub === truckUser) throw new ForbiddenException();
    // @ts-expect-error Rota legada já presente no runtime; implementar vídeo em release separado.
    return this.service.getLiveVideo(query, req.user?.role);
  }
}
