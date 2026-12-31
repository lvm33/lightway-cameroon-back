import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../core/redis/redis.service';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';

/** Échecs de connexion tolérés sur la fenêtre avant verrouillage (A3). */
export const SEUIL_ECHECS = 5;
/** Fenêtre glissante des échecs et durée du verrouillage, en secondes. */
export const FENETRE_ECHECS_S = 15 * 60;

const PREFIXE_ECHECS = 'echecs:';
const PREFIXE_QUOTA = 'quota:';

/**
 * Compteurs Redis des tentatives : échecs de connexion par identifiant et par IP (A3), quotas
 * par action (inscription, renvoi de code, mot de passe oublié). Une clé dépassée donne 429
 * avec le délai restant.
 */
@Injectable()
export class LimiteurTentatives {
  constructor(private readonly redis: RedisService) {}

  /** Lève TROP_DE_TENTATIVES si l'une des clés a atteint le seuil d'échecs. */
  async verifier(cles: string[]): Promise<void> {
    for (const cle of cles) {
      const k = PREFIXE_ECHECS + cle;
      const nombre = Number(await this.redis.client.get(k)) || 0;
      if (nombre >= SEUIL_ECHECS) {
        const ttl = await this.redis.client.ttl(k);
        throw new ErreurMetier('TROP_DE_TENTATIVES', {
          retryAfter: ttl > 0 ? ttl : FENETRE_ECHECS_S,
        });
      }
    }
  }

  /** Compte un échec sur chaque clé ; retourne vrai si l'une vient d'atteindre le seuil. */
  async compterEchec(cles: string[]): Promise<boolean> {
    let verrouille = false;
    for (const cle of cles) {
      const k = PREFIXE_ECHECS + cle;
      const [[, nombre]] = (await this.redis.client
        .multi()
        .incr(k)
        .expire(k, FENETRE_ECHECS_S, 'NX')
        .exec()) as [[Error | null, number], [Error | null, number]];
      if (nombre === SEUIL_ECHECS) verrouille = true;
    }
    return verrouille;
  }

  /** Remet à zéro les échecs (connexion réussie). */
  async effacer(cles: string[]): Promise<void> {
    if (cles.length)
      await this.redis.client.del(...cles.map((c) => PREFIXE_ECHECS + c));
  }

  /** Rend son quota entier à la clé. */
  async retablirQuota(cle: string): Promise<void> {
    await this.redis.client.del(PREFIXE_QUOTA + cle);
  }

  /**
   * Consomme une unité du quota `limite` par fenêtre de `fenetreS` secondes ; lève
   * TROP_DE_TENTATIVES une fois le quota épuisé.
   */
  async consommerQuota(
    cle: string,
    limite: number,
    fenetreS: number,
  ): Promise<void> {
    const k = PREFIXE_QUOTA + cle;
    const [[, nombre], , [, ttl]] = (await this.redis.client
      .multi()
      .incr(k)
      .expire(k, fenetreS, 'NX')
      .ttl(k)
      .exec()) as [[Error | null, number], unknown, [Error | null, number]];
    if (nombre > limite)
      throw new ErreurMetier('TROP_DE_TENTATIVES', {
        retryAfter: ttl > 0 ? ttl : fenetreS,
      });
  }
}
