import { Controller, Get, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { RedisService } from '../redis/redis.service';
import { Public } from '../security/auth.decorators';

@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly redisService: RedisService,
  ) {}

  @Get('live')
  checkLiveness(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  async checkReadiness(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{
    status: 'ok' | 'error';
    checks: { database: 'ok' | 'error'; redis: 'ok' | 'error' };
  }> {
    const [database, redis] = await Promise.allSettled([
      this.dataSource.query('SELECT 1'),
      this.redisService.ping(),
    ]);
    const checks = {
      database: database.status === 'fulfilled' ? 'ok' : 'error',
      redis: redis.status === 'fulfilled' ? 'ok' : 'error',
    } as const;

    if (database.status === 'rejected' || redis.status === 'rejected') {
      response.status(503);
      return { status: 'error', checks };
    }

    return { status: 'ok', checks: { database: 'ok', redis: 'ok' } };
  }
}
