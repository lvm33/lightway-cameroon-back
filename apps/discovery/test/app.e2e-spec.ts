import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { FakeConsul } from '../../../libs/consul/testing/fake-consul';
import { DiscoveryModule } from '../src/discovery.module';

describe('Discovery (e2e)', () => {
  const consul = new FakeConsul();
  let app: INestApplication;

  beforeAll(async () => {
    process.env.CONSUL_URL = await consul.start();
    const moduleRef = await Test.createTestingModule({
      imports: [DiscoveryModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  beforeEach(() => {
    consul.down = false;
    consul.instances = [
      {
        id: 'identite-a',
        service: 'identite-service',
        address: 'identite-a',
        port: 3001,
        status: 'passing',
        tags: ['identite'],
      },
      {
        id: 'identite-b',
        service: 'identite-service',
        address: 'identite-b',
        port: 3001,
        status: 'critical',
        tags: ['identite'],
      },
      {
        id: 'passerelle',
        service: 'api-gateway',
        address: 'api-gateway',
        port: 3000,
        status: 'passing',
        tags: ['passerelle'],
      },
    ];
  });

  afterAll(async () => {
    await app.close();
    await consul.stop();
  });

  it('liste les services et résume leur santé', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/discovery/services')
      .expect(200);
    expect(res.body).toEqual([
      {
        name: 'api-gateway',
        tags: ['passerelle'],
        status: 'passing',
        instances: { total: 1, passing: 1 },
      },
      {
        name: 'consul',
        tags: [],
        status: 'critical',
        instances: { total: 0, passing: 0 },
      },
      {
        name: 'identite-service',
        tags: ['identite'],
        status: 'warning',
        instances: { total: 2, passing: 1 },
      },
    ]);
  });

  it("détaille les instances d'un service et leurs sondes", async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/discovery/services/identite-service')
      .expect(200);
    expect(res.body.status).toBe('warning');
    expect(res.body.instances).toHaveLength(2);
    expect(res.body.instances[1]).toMatchObject({
      id: 'identite-b',
      address: 'identite-b',
      port: 3001,
      status: 'critical',
    });
    expect(res.body.instances[1].checks).toHaveLength(2);
  });

  it('répond 404 pour un service inconnu', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/discovery/services/inconnu')
      .expect(404);
  });

  it("indique l'état du registre", async () => {
    await request(app.getHttpServer())
      .get('/api/v1/discovery/status')
      .expect(200, { consul: { reachable: true, leader: '10.0.0.1:8300' } });
    consul.down = true;
    await request(app.getHttpServer())
      .get('/api/v1/discovery/status')
      .expect(200, { consul: { reachable: false, leader: null } });
  });

  it('répond 503 quand Consul est injoignable', async () => {
    consul.down = true;
    await request(app.getHttpServer())
      .get('/api/v1/discovery/services')
      .expect(503);
  });

  it('expose sa sonde de vivacité', async () => {
    await request(app.getHttpServer())
      .get('/health/live')
      .expect(200, { status: 'ok' });
  });
});
