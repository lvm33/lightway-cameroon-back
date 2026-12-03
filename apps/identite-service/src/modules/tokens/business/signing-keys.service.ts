import {
  generateKeyPairSync,
  type KeyObject,
  createPrivateKey,
  createPublicKey,
} from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig, JwtConfig } from '../../../core/config/app-config';

export interface CleSignature {
  kid: string;
  privee: KeyObject;
  publique: KeyObject;
}

export interface Jwk {
  kty: string;
  kid: string;
  use: 'sig';
  alg: 'RS256';
  n: string;
  e: string;
}

/**
 * Clés RS256 : chaque fichier <kid>.pem du dossier JWT_KEYS_DIR est une clé privée PKCS#8.
 * La clé active signe ; toutes sont publiées dans le JWKS, ce qui permet une rotation sans
 * interruption (ajouter la nouvelle clé, l'activer, retirer l'ancienne après 15 minutes).
 */
@Injectable()
export class SigningKeysService implements OnModuleInit {
  private readonly logger = new Logger(SigningKeysService.name);
  private readonly cles = new Map<string, CleSignature>();
  private kidActif = '';

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  onModuleInit(): void {
    const jwt = this.config.getOrThrow<JwtConfig>('jwt');
    if (jwt.keysDir) this.chargerDossier(jwt.keysDir);
    if (this.cles.size === 0) this.genererCleEphemere();
    const kids = [...this.cles.keys()].sort();
    this.kidActif = jwt.activeKid ?? kids[kids.length - 1];
    if (!this.cles.has(this.kidActif))
      throw new Error(`JWT_ACTIVE_KID « ${this.kidActif} » introuvable`);
  }

  active(): CleSignature {
    return this.cles.get(this.kidActif)!;
  }

  clePublique(kid: string): KeyObject | undefined {
    return this.cles.get(kid)?.publique;
  }

  jwks(): { keys: Jwk[] } {
    return {
      keys: [...this.cles.values()].map(({ kid, publique }) => {
        const { kty, n, e } = publique.export({ format: 'jwk' });
        return { kty: kty!, kid, use: 'sig', alg: 'RS256', n: n!, e: e! };
      }),
    };
  }

  private chargerDossier(dossier: string): void {
    for (const fichier of readdirSync(dossier).filter((f) =>
      f.endsWith('.pem'),
    )) {
      const privee = createPrivateKey(readFileSync(join(dossier, fichier)));
      const kid = basename(fichier, '.pem');
      this.cles.set(kid, { kid, privee, publique: createPublicKey(privee) });
    }
  }

  /** Développement uniquement (interdit en production par la validation de la configuration). */
  private genererCleEphemere(): void {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const kid = `dev-${new Date().toISOString().slice(0, 10)}`;
    this.cles.set(kid, { kid, privee: privateKey, publique: publicKey });
    this.logger.warn(
      'Aucune clé dans JWT_KEYS_DIR : clé RS256 éphémère générée (les jetons ne survivront pas au redémarrage).',
    );
  }
}
