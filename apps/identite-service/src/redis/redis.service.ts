import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import {
  AppConfig,
  RedisConfig as RedisConnectionConfig,
} from '../config/app-config';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly client: Redis;

  constructor(config: ConfigService<AppConfig, true>) {
    const redis = config.getOrThrow<RedisConnectionConfig>('redis');
    this.client = new Redis({
      host: redis.host,
      port: redis.port,
      password: redis.password,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'ready') {
      await this.client.quit();
      return;
    }

    this.client.disconnect();
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }

  async valeurs(keys: string[]): Promise<Array<string | null>> {
    if (keys.length === 0) {
      return [];
    }
    return this.client.mget(...keys);
  }

  async ttlSecondes(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  async incrementerFenetre(key: string, ttlSecondes: number): Promise<number> {
    const count = await this.client.eval(
      `local count = redis.call('INCR', KEYS[1])
       if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
       return count`,
      1,
      key,
      String(ttlSecondes),
    );
    return Number(count);
  }
}
