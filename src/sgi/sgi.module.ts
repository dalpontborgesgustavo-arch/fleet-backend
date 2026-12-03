import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import {
  SgiController,
  SgiEditorGuard,
  SgiReaderGuard,
} from './sgi.controller';
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [SgiController],
  providers: [SgiEditorGuard, SgiReaderGuard],
})
export class SgiModule {}
