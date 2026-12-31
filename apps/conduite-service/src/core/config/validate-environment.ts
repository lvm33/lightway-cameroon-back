import type { AppConfig } from './app-config';

/** Configuration validée au démarrage : une valeur invalide arrête le service avec un message explicite. */
export function validateEnvironment(
  env: Record<string, unknown>,
): Record<string, unknown> {
  const url = texte(env.OSRM_URL, 'http://localhost:5000').replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/.test(url))
    throw new Error('OSRM_URL must be an http(s) URL');
  const config: AppConfig = {
    redis: {
      host: texte(env.REDIS_HOST, 'localhost'),
      port: entier(env.REDIS_PORT, 'REDIS_PORT', 6379, 65_535),
      password: texte(env.REDIS_PASSWORD, '') || undefined,
    },
    osrm: {
      url,
      delaiMaxMs: entier(
        env.OSRM_DELAI_MAX_MS,
        'OSRM_DELAI_MAX_MS',
        3000,
        30_000,
      ),
    },
  };
  return { ...config };
}

function texte(valeur: unknown, defaut: string): string {
  return typeof valeur === 'string' && valeur.trim() ? valeur.trim() : defaut;
}

function entier(
  valeur: unknown,
  nom: string,
  defaut: number,
  max: number,
): number {
  if (valeur === undefined || valeur === '') return defaut;
  const n = Number(valeur);
  if (!Number.isInteger(n) || n < 1 || n > max)
    throw new Error(`${nom} must be an integer between 1 and ${max}`);
  return n;
}
