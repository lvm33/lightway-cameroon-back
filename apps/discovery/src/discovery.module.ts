import { Module } from '@nestjs/common';
import { ConsulModule } from '@app/consul';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';

@Module({
  imports: [
    ConsulModule.forRoot({
      serviceName: 'discovery',
      defaultPort: 3002,
      tags: ['registre'],
    }),
  ],
  controllers: [DiscoveryController],
  providers: [DiscoveryService],
})
export class DiscoveryModule {}
