import { matchRoute } from './gateway.routes';

describe('matchRoute', () => {
  const routes = [
    { prefix: '/api/v1/auth', service: 'identite-service' },
    { prefix: '/api/v1/auth/admin', service: 'admin-service' },
    { prefix: '/api/v1/conduite', service: 'conduite-service' },
    { prefix: '/.well-known/jwks.json', service: 'identite-service' },
  ];

  it.each([
    ['/api/v1/auth', 'identite-service'],
    ['/api/v1/auth/login', 'identite-service'],
    ['/api/v1/auth/admin/x', 'admin-service'],
    ['/api/v1/conduite/lieux/recherche', 'conduite-service'],
    ['/.well-known/jwks.json', 'identite-service'],
  ])('%s → %s', (path, service) => {
    expect(matchRoute(path, routes)?.service).toBe(service);
  });

  it.each(['/api/v1/authentification', '/api/v1', '/health/live', '/'])(
    '%s ne correspond à aucune route',
    (path) => {
      expect(matchRoute(path, routes)).toBeUndefined();
    },
  );
});
