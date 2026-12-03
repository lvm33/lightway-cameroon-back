import { ConsulClient } from './consul.client';
import { resolveConsulOptions } from './consul.options';
import { ServiceRegistrar } from './service-registrar';

describe('ServiceRegistrar', () => {
  const options = resolveConsulOptions(
    { serviceName: 'identite-service', defaultPort: 3001, tags: ['identite'] },
    {
      SERVICE_ADDRESS: 'identite-service',
      CONSUL_CHECK_ADDRESS: 'host.docker.internal',
      SERVICE_ID: 'identite-1',
    },
  );

  afterEach(() => jest.useRealTimers());

  it('décrit l’instance et sa sonde de vivacité', () => {
    const registrar = new ServiceRegistrar({} as ConsulClient, options);
    expect(registrar.registration()).toMatchObject({
      ID: 'identite-1',
      Name: 'identite-service',
      Address: 'identite-service',
      Port: 3001,
      Tags: ['identite'],
      Check: {
        HTTP: 'http://host.docker.internal:3001/health/live',
        Interval: '10s',
        DeregisterCriticalServiceAfter: '1m',
        Status: 'passing',
      },
    });
  });

  it("retente l'enregistrement tant que Consul est injoignable, sans lever", async () => {
    jest.useFakeTimers();
    const register = jest
      .fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce(undefined);
    const registrar = new ServiceRegistrar(
      { register } as unknown as ConsulClient,
      options,
    );
    await registrar.start();
    expect(registrar.isRegistered).toBe(false);
    await jest.advanceTimersByTimeAsync(1000);
    expect(register).toHaveBeenCalledTimes(2);
    expect(registrar.isRegistered).toBe(true);
  });

  it("retire l'instance à l'arrêt", async () => {
    const consul = {
      register: jest.fn().mockResolvedValue(undefined),
      deregister: jest.fn().mockResolvedValue(undefined),
    };
    const registrar = new ServiceRegistrar(
      consul as unknown as ConsulClient,
      options,
    );
    await registrar.start();
    await registrar.beforeApplicationShutdown();
    expect(consul.deregister).toHaveBeenCalledWith('identite-1');
  });

  it("ne retire rien et cesse de retenter si l'instance n'a jamais été enregistrée", async () => {
    jest.useFakeTimers();
    const consul = {
      register: jest.fn().mockRejectedValue(new Error('down')),
      deregister: jest.fn(),
    };
    const registrar = new ServiceRegistrar(
      consul as unknown as ConsulClient,
      options,
    );
    await registrar.start();
    await registrar.beforeApplicationShutdown();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(consul.register).toHaveBeenCalledTimes(1);
    expect(consul.deregister).not.toHaveBeenCalled();
  });
});
