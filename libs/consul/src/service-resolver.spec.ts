import {
  ConsulClient,
  ConsulError,
  type ConsulServiceEntry,
} from './consul.client';
import { type ConsulOptions, resolveConsulOptions } from './consul.options';
import {
  NoHealthyInstanceError,
  RegistryUnavailableError,
  ServiceResolver,
} from './service-resolver';

const entry = (
  id: string,
  address: string,
  port: number,
): ConsulServiceEntry => ({
  Node: { Node: 'n1', Address: '10.0.0.9' },
  Service: {
    ID: id,
    Service: 'identite-service',
    Address: address,
    Port: port,
    Tags: [],
    Meta: null,
  },
  Checks: [],
});

describe('ServiceResolver', () => {
  let now: number;
  let health: jest.Mock;
  let resolver: ServiceResolver;
  const options: ConsulOptions = resolveConsulOptions(
    { serviceName: 'test', defaultPort: 1, cacheTtlMs: 5000 },
    {},
  );

  beforeEach(() => {
    now = 1_000;
    health = jest.fn();
    const client = { health } as unknown as ConsulClient;
    resolver = new ServiceResolver(client, options, () => now);
  });

  it('ne demande que les instances saines et construit leur URL', async () => {
    health.mockResolvedValue([entry('a', 'identite-a', 3001)]);
    await expect(resolver.resolve('identite-service')).resolves.toMatchObject({
      id: 'a',
      url: 'http://identite-a:3001',
    });
    expect(health).toHaveBeenCalledWith('identite-service', true);
  });

  it("utilise l'adresse du nœud quand le service n'en déclare pas, et met les IPv6 entre crochets", async () => {
    health.mockResolvedValue([
      entry('a', '', 3001),
      entry('b', 'fd00::2', 3001),
    ]);
    const list = await resolver.instances('identite-service');
    expect(list.map((i) => i.url)).toEqual([
      'http://10.0.0.9:3001',
      'http://[fd00::2]:3001',
    ]);
  });

  it('répartit à tour de rôle entre les instances', async () => {
    health.mockResolvedValue([entry('b', 'h2', 2), entry('a', 'h1', 1)]);
    const ids = [];
    for (let i = 0; i < 4; i++)
      ids.push((await resolver.resolve('identite-service')).id);
    expect(ids).toEqual(['a', 'b', 'a', 'b']);
  });

  it('garde la liste en cache pendant cacheTtlMs puis la relit', async () => {
    health.mockResolvedValue([entry('a', 'h1', 1)]);
    await resolver.resolve('identite-service');
    now += 4_999;
    await resolver.resolve('identite-service');
    expect(health).toHaveBeenCalledTimes(1);
    now += 1;
    await resolver.resolve('identite-service');
    expect(health).toHaveBeenCalledTimes(2);
  });

  it('regroupe les lectures simultanées en un seul appel à Consul', async () => {
    health.mockResolvedValue([entry('a', 'h1', 1)]);
    await Promise.all([
      resolver.resolve('identite-service'),
      resolver.resolve('identite-service'),
    ]);
    expect(health).toHaveBeenCalledTimes(1);
  });

  it('continue avec la dernière liste connue si Consul devient injoignable', async () => {
    health
      .mockResolvedValueOnce([entry('a', 'h1', 1)])
      .mockRejectedValueOnce(new ConsulError('injoignable'));
    await resolver.resolve('identite-service');
    now += 10_000;
    await expect(resolver.resolve('identite-service')).resolves.toMatchObject({
      id: 'a',
    });
  });

  it('signale un registre indisponible quand rien n’est en cache', async () => {
    health.mockRejectedValue(new ConsulError('injoignable'));
    await expect(resolver.resolve('identite-service')).rejects.toBeInstanceOf(
      RegistryUnavailableError,
    );
  });

  it("signale l'absence d'instance saine", async () => {
    health.mockResolvedValue([]);
    await expect(resolver.resolve('identite-service')).rejects.toBeInstanceOf(
      NoHealthyInstanceError,
    );
  });

  it('invalidate force une nouvelle lecture', async () => {
    health.mockResolvedValue([entry('a', 'h1', 1)]);
    await resolver.resolve('identite-service');
    resolver.invalidate('identite-service');
    await resolver.resolve('identite-service');
    expect(health).toHaveBeenCalledTimes(2);
  });
});
