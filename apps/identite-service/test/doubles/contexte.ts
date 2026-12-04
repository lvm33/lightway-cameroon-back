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
import { AmorcageSuperAdministrateurService } from '../../src/modules/users/business/amorcage-super-administrateur.service';
import { GestionComptesService } from '../../src/modules/users/business/gestion-comptes.service';
import { InvitationService } from '../../src/modules/users/business/invitation.service';
import { CodeService } from '../../src/modules/verification/business/code.service';
import {
  ComptesLiesEnMemoire,
  FauxGoogle,
  InvitationsEnMemoire,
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
  webAdminUrl: 'https://admin.lightway.test/',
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
  const hasher = new PasswordHasherService();
  const journal = new JournalSecuriteService(journalRepo);
  const invitationsRepo = new InvitationsEnMemoire();
  const invitations = new InvitationService(
    invitationsRepo,
    utilisateurs,
    notifications,
    hasher,
    journal,
    config,
  );
  const comptes = new GestionComptesService(
    utilisateurs,
    invitations,
    tokens,
    journal,
  );
  const amorcage = new AmorcageSuperAdministrateurService(
    utilisateurs,
    invitations,
    journal,
  );
  const auth = new AuthService(
    utilisateurs,
    comptesLies,
    hasher,
    codes,
    tokens,
    limiteur,
    journal,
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
    invitationsRepo,
    invitations,
    comptes,
    amorcage,
  };
}
