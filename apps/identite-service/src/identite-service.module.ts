import { Module } from '@nestjs/common';
import { IdentiteServiceController } from './identite-service.controller';
import { IdentiteServiceService } from './identite-service.service';

@Module({
  imports: [],
  controllers: [IdentiteServiceController],
  providers: [IdentiteServiceService],
})
export class IdentiteServiceModule {}
