import { Module } from '@nestjs/common';
import { CartographieModule } from '../cartographie/cartographie.module';
import { CACHE_ITINERAIRES } from './business/cache-itineraires';
import { ItinerairesService } from './business/itineraires.service';
import { RedisCacheItineraires } from './data-access/redis-cache-itineraires';
import { ItinerairesController } from './presentation/itineraires.controller';

@Module({
  imports: [CartographieModule],
  controllers: [ItinerairesController],
  providers: [
    ItinerairesService,
    { provide: CACHE_ITINERAIRES, useClass: RedisCacheItineraires },
  ],
})
export class ItinerairesModule {}
