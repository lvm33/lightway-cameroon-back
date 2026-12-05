import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../modules/security/rbac/public.decorator';
import { RedisService } from '../redis/redis.service';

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
  async checkReadiness(): Promise<{
    status: 'ok';
    checks: { database: 'ok'; redis: 'ok' };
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
      throw new ServiceUnavailableException({ status: 'error', checks });
    }

    return { status: 'ok', checks: { database: 'ok', redis: 'ok' } };
  }
}
