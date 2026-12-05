import { Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';

type ThrottlerStorageRecord = Awaited<
  ReturnType<ThrottlerStorage['increment']>
>;
import { RedisService } from '../../../core/redis/redis.service';

/**
 * Stockage Redis de @nestjs/throttler : les compteurs sont partagés entre les instances du
 * service. Fenêtre fixe, avec blocage de `blockDuration` une fois la limite dépassée.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: RedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const base = `throttle:${throttlerName}:${key}`;
    const cleBlocage = `${base}:bloque`;
    const client = this.redis.client;

    const blocage = await client.pttl(cleBlocage);
    if (blocage > 0) {
      return {
        totalHits: limit + 1,
        timeToExpire: Math.ceil(blocage / 1000),
        isBlocked: true,
        timeToBlockExpire: Math.ceil(blocage / 1000),
      };
    }

    const [[, totalHits], , [, restant]] = (await client
      .multi()
      .incr(base)
      .pexpire(base, ttl, 'NX')
      .pttl(base)
      .exec()) as [[Error | null, number], unknown, [Error | null, number]];
    const timeToExpire = Math.ceil(Math.max(restant, 0) / 1000);

    if (totalHits > limit) {
      const duree = blockDuration > 0 ? blockDuration : restant;
      await client.set(cleBlocage, '1', 'PX', Math.max(duree, 1));
      return {
        totalHits,
        timeToExpire,
        isBlocked: true,
        timeToBlockExpire: Math.ceil(Math.max(duree, 1) / 1000),
      };
    }
    return { totalHits, timeToExpire, isBlocked: false, timeToBlockExpire: 0 };
  }
}
