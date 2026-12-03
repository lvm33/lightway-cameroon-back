import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import RedisMock from 'ioredis-mock';
import type Redis from 'ioredis';
import type { AppConfig } from '../../src/core/config/app-config';
import { EventPublisher } from '../../src/core/events/event-publisher';
import { RedisService } from '../../src/core/redis/redis.service';
import { AuthService } from '../../src/modules/auth/business/auth.service';
import { PasswordHasherService } from '../../src/modules/auth/business/password-hasher.service';
import { JournalSecuriteService } from '../../src/modules/security/audit/journal-securite.service';
import { LimiteurTentatives } from '../../src/modules/security/rate-limit/limiteur-tentatives.service';
import { SigningKeysService } from '../../src/modules/tokens/business/signing-keys.service';
import { TokenService } from '../../src/modules/tokens/business/token.service';
import { CodeService } from '../../src/modules/verification/business/code.service';
import {
  ComptesLiesEnMemoire,
  FauxGoogle,
  JournalEnMemoire,
  NotificationsCapturees,
  RefreshTokensEnMemoire,
  UtilisateursEnMemoire,
} from './memoire';

// Journaux Nest coupés pendant les tests unitaires (clé éphémère, erreurs attendues).
Logger.overrideLogger(false);

export const CONFIG_TEST = {
  jwt: { issuer: 'lightway-identite', audience: 'lightway-api' },
  googleClientIds: ['client-test.apps.googleusercontent.com'],
  webOrigins: ['https://admin.lightway.test'],
  notification: 'console',
};

export function configTest(): ConfigService<AppConfig, true> {
  return new ConfigService(CONFIG_TEST) as unknown as ConfigService<
    AppConfig,
    true
  >;
}

/**
 * Service d'authentification complet sur doublures en mémoire et Redis simulé. Les instances
 * d'ioredis-mock partagent leurs données : la base est vidée à chaque contexte.
 */
export async function creerContexte() {
  const redisClient = new RedisMock() as unknown as Redis;
  await redisClient.flushall();
  const redis = new RedisService(redisClient);
  const config = configTest();
  const cles = new SigningKeysService(config);
  cles.onModuleInit();
  const utilisateurs = new UtilisateursEnMemoire();
  const comptesLies = new ComptesLiesEnMemoire(utilisateurs);
  const refreshTokens = new RefreshTokensEnMemoire();
  const journalRepo = new JournalEnMemoire();
  const notifications = new NotificationsCapturees();
  const google = new FauxGoogle();
  const tokens = new TokenService(cles, refreshTokens, config);
  const codes = new CodeService(redis, notifications);
  const limiteur = new LimiteurTentatives(redis);
  const evenements = new EventPublisher(redis);
  const auth = new AuthService(
    utilisateurs,
    comptesLies,
    new PasswordHasherService(),
    codes,
    tokens,
    limiteur,
    new JournalSecuriteService(journalRepo),
    evenements,
    google,
  );
  return {
    redisClient,
    redis,
    config,
    cles,
    utilisateurs,
    comptesLies,
    refreshTokens,
    journalRepo,
    notifications,
    google,
    tokens,
    codes,
    limiteur,
    auth,
  };
}
