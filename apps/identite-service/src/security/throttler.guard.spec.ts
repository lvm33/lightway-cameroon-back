import { Controller, Get, INestApplication } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { ProblemExceptionFilter } from '../common/problem-exception.filter';
import { RetryAfterThrottlerGuard } from './retry-after-throttler.guard';

@Controller('throttle-test')
class ThrottleTestController {
  @Get()
  get(): { status: string } {
    return { status: 'ok' };
  }
}

describe('RetryAfterThrottlerGuard', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1 }])],
      controllers: [ThrottleTestController],
      providers: [
        { provide: APP_GUARD, useClass: RetryAfterThrottlerGuard },
        { provide: APP_FILTER, useClass: ProblemExceptionFilter },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 429 with Retry-After and Problem Details after the global limit', async () => {
    await request(app.getHttpServer()).get('/throttle-test').expect(200);
    const response = await request(app.getHttpServer())
      .get('/throttle-test')
      .expect(429)
      .expect('Content-Type', /application\/problem\+json/);

    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect(response.body).toMatchObject({
      status: 429,
      code: 'TROP_DE_TENTATIVES',
      instance: '/throttle-test',
    });
  });
});
