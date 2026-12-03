import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { HealthController } from './../src/core/health/health.controller';
import { RedisService } from './../src/core/redis/redis.service';

describe('HealthController (e2e)', () => {
  let app: INestApplication<App>;
  const dataSource = {
    query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
  };
  const redisService = { ping: jest.fn().mockResolvedValue('PONG') };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: DataSource, useValue: dataSource },
        { provide: RedisService, useValue: redisService },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await app.close();
  });

  it('GET /health/live returns 200 without checking dependencies', async () => {
    return request(app.getHttpServer())
      .get('/health/live')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('GET /health/ready checks PostgreSQL and Redis', async () => {
    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(200)
      .expect({
        status: 'ok',
        checks: { database: 'ok', redis: 'ok' },
      });

    expect(dataSource.query).toHaveBeenCalledWith('SELECT 1');
    expect(redisService.ping).toHaveBeenCalledTimes(1);
  });

  it('GET /health/ready returns 503 when a dependency is unavailable', async () => {
    dataSource.query.mockRejectedValueOnce(new Error('database unavailable'));

    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(503)
      .expect({
        status: 'error',
        checks: { database: 'error', redis: 'ok' },
      });
  });

  it('GET /health/ready returns 503 when Redis is unavailable', async () => {
    redisService.ping.mockRejectedValueOnce(new Error('redis unavailable'));

    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(503)
      .expect({
        status: 'error',
        checks: { database: 'ok', redis: 'error' },
      });
  });
});
