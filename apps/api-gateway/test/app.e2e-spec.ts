import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { FakeConsul } from '../../../libs/consul/testing/fake-consul';
import { ApiGatewayModule } from '../src/api-gateway.module';
import { setupGateway } from '../src/gateway.setup';

/** Service amont simulé : renvoie ce qu'il a reçu (méthode, chemin, en-têtes, corps). */
function startEcho(name: string, behaviour: { delayMs?: number } = {}) {
  const server = createServer((req: IncomingMessage, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString()));
    req.on('end', () => {
      const send = () => {
        res.writeHead(201, {
          'content-type': 'application/json',
          'set-cookie': 'refresh_token=abc; Path=/api/v1/auth; HttpOnly',
          connection: 'keep-alive',
        });
        res.end(
          JSON.stringify({
            instance: name,
            method: req.method,
            url: req.url,
            headers: req.headers,
            body,
          }),
        );
      };
      if (behaviour.delayMs) setTimeout(send, behaviour.delayMs).unref();
      else send();
    });
  });
  return new Promise<{ server: Server; port: number }>((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, port: (server.address() as AddressInfo).port }),
    ),
  );
}

describe('Passerelle (e2e)', () => {
  const consul = new FakeConsul();
  let app: INestApplication;
  let echoA: { server: Server; port: number };
  let echoB: { server: Server; port: number };
  let slow: { server: Server; port: number };

  beforeAll(async () => {
    process.env.CONSUL_URL = await consul.start();
    process.env.CONSUL_CACHE_TTL_MS = '0';
    process.env.GATEWAY_UPSTREAM_TIMEOUT_MS = '300';
    process.env.GATEWAY_CORS_ORIGINS = 'https://admin.lightway.cm';
    echoA = await startEcho('A');
    echoB = await startEcho('B');
    slow = await startEcho('lent', { delayMs: 1000 });

    const moduleRef = await Test.createTestingModule({
      imports: [ApiGatewayModule],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
    setupGateway(app);
    await app.init();
  });

  beforeEach(() => {
    consul.down = false;
    consul.instances = [
      {
        id: 'identite-a',
        service: 'identite-service',
        address: '127.0.0.1',
        port: echoA.port,
        status: 'passing',
      },
      {
        id: 'identite-b',
        service: 'identite-service',
        address: '127.0.0.1',
        port: echoB.port,
        status: 'passing',
      },
    ];
  });

  afterAll(async () => {
    await app.close();
    for (const s of [echoA, echoB, slow]) {
      s.server.closeAllConnections();
      s.server.close();
    }
    await consul.stop();
  });

  it('transmet méthode, chemin, requête, corps et en-têtes au service résolu dans Consul', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login?x=1')
      .set('content-type', 'application/json')
      .set('authorization', 'Bearer jeton')
      .set('x-request-id', 'trace-123')
      .send({ identifiant: 'aicha@exemple.cm', motDePasse: 'secret' })
      .expect(201);

    expect(res.body).toMatchObject({
      method: 'POST',
      url: '/api/v1/auth/login?x=1',
    });
    expect(JSON.parse(res.body.body)).toEqual({
      identifiant: 'aicha@exemple.cm',
      motDePasse: 'secret',
    });
    expect(res.body.headers).toMatchObject({
      authorization: 'Bearer jeton',
      'x-request-id': 'trace-123',
      'x-forwarded-proto': 'http',
    });
    expect(res.body.headers['x-forwarded-for']).toBeTruthy();
    expect(res.headers['x-request-id']).toBe('trace-123');
    expect(res.headers['set-cookie']).toEqual([
      'refresh_token=abc; Path=/api/v1/auth; HttpOnly',
    ]);
    // En-têtes de sécurité ajoutés par helmet.
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('génère un X-Request-Id quand le client n’en fournit pas', async () => {
    const res = await request(app.getHttpServer())
      .get('/.well-known/jwks.json')
      .expect(201);
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.headers['x-request-id']).toBe(res.headers['x-request-id']);
  });

  it('répartit les requêtes entre les instances saines et ignore les instances en échec', async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++)
      seen.add(
        (await request(app.getHttpServer()).get('/api/v1/users/me')).body
          .instance,
      );
    expect(seen).toEqual(new Set(['A', 'B']));

    consul.instances[1].status = 'critical';
    for (let i = 0; i < 3; i++) {
      expect(
        (await request(app.getHttpServer()).get('/api/v1/users/me')).body
          .instance,
      ).toBe('A');
    }
  });

  it('répond 503 SERVICE_INDISPONIBLE sans instance saine', async () => {
    consul.instances = [];
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/login')
      .expect(503);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({
      status: 503,
      code: 'SERVICE_INDISPONIBLE',
      instance: '/api/v1/auth/login',
    });
    expect(res.body.traceId).toBe(res.headers['x-request-id']);
  });

  it('répond 503 quand Consul est injoignable', async () => {
    consul.down = true;
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/login')
      .expect(503);
    expect(res.body.code).toBe('SERVICE_INDISPONIBLE');
  });

  it("répond 503 quand l'instance enregistrée ne répond plus", async () => {
    const dead = await startEcho('mort');
    await new Promise((r) => dead.server.close(r));
    consul.instances = [
      {
        id: 'mort',
        service: 'identite-service',
        address: '127.0.0.1',
        port: dead.port,
        status: 'passing',
      },
    ];
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/login')
      .expect(503);
    expect(res.body.code).toBe('SERVICE_INDISPONIBLE');
  });

  it('répond 504 DELAI_DEPASSE quand le service est trop lent', async () => {
    consul.instances = [
      {
        id: 'lent',
        service: 'identite-service',
        address: '127.0.0.1',
        port: slow.port,
        status: 'passing',
      },
    ];
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/login')
      .expect(504);
    expect(res.body.code).toBe('DELAI_DEPASSE');
  });

  it('répond 404 ROUTE_INCONNUE hors de la table de routage', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/inconnu')
      .expect(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({
      code: 'ROUTE_INCONNUE',
      instance: '/api/v1/inconnu',
    });
  });

  it('expose sa propre sonde de vivacité', async () => {
    await request(app.getHttpServer())
      .get('/health/live')
      .expect(200, { status: 'ok' });
  });

  it("autorise l'origine de la plateforme d'administration (CORS avec cookies)", async () => {
    const res = await request(app.getHttpServer())
      .options('/api/v1/auth/refresh')
      .set('origin', 'https://admin.lightway.cm')
      .set('access-control-request-method', 'POST')
      .expect(204);
    expect(res.headers['access-control-allow-origin']).toBe(
      'https://admin.lightway.cm',
    );
    expect(res.headers['access-control-allow-credentials']).toBe('true');

    const other = await request(app.getHttpServer())
      .options('/api/v1/auth/refresh')
      .set('origin', 'https://pirate.example')
      .set('access-control-request-method', 'POST');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
