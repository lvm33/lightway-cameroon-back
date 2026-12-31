import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../core/redis/redis.service';
import type { Itineraire } from '../../cartographie/business/moteur-routage.port';
import type { CacheItineraires } from '../business/cache-itineraires';

const DUREE_S = 1800;

@Injectable()
export class RedisCacheItineraires implements CacheItineraires {
  constructor(private readonly redis: RedisService) {}

  async enregistrer(id: string, itineraires: Itineraire[]): Promise<void> {
    await this.redis.client.set(
      `itineraire:${id}`,
      JSON.stringify(itineraires),
      'EX',
      DUREE_S,
    );
  }
}
