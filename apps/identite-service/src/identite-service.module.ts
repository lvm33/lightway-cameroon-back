import { Module } from '@nestjs/common';
import { ConsulModule } from '@app/consul';
import { IdentiteServiceController } from './identite-service.controller';
import { IdentiteServiceService } from './identite-service.service';

@Module({
  imports: [
    ConsulModule.forRoot({
      serviceName: 'identite-service',
      defaultPort: 3001,
      tags: ['identite'],
    }),
  ],
  controllers: [IdentiteServiceController],
  providers: [IdentiteServiceService],
})
export class IdentiteServiceModule {}
