import { Module } from '@nestjs/common';
import { ConduiteController } from './conduite.controller';
import { ConduiteService } from './conduite.service';

@Module({
  controllers: [ConduiteController],
  providers: [ConduiteService],
})
export class ConduiteModule {}
