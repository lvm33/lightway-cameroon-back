import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { RedisService } from '../../../core/redis/redis.service';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { Canal } from '../../../shared/identifiant';
import type { NotificationPort } from '../../notification/domain/notification.port';
import type { ObjetCode } from '../../notification/domain/notification.types';
import { NOTIFICATION_PORT } from '../../notification/notification.tokens';

/** Validité d'un code (A2). */
export const DUREE_CODE_S = 10 * 60;
/** Essais avant invalidation du code. */
export const ESSAIS_MAX = 5;
/**
 * Durée de conservation dans Redis, plus longue que la validité : un code périmé reste
 * reconnaissable, ce qui permet de répondre CODE_EXPIRE (410) plutôt que CODE_INVALIDE.
 */
const CONSERVATION_S = 24 * 60 * 60;

export interface DestinataireCode {
  utilisateurId: string;
  /** Adresse e-mail ou numéro E.164, selon le canal. */
  adresse: string;
  canal: Canal;
  langue: 'fr' | 'en';
}

function empreinteCode(code: string): Buffer {
  return createHash('sha256').update(code).digest();
}

/**
 * Codes à usage unique de 6 chiffres (A2) : vérification du compte, réinitialisation du mot
 * de passe, second facteur. Seule l'empreinte est conservée ; un nouveau code remplace le
 * précédent.
 */
@Injectable()
export class CodeService {
  constructor(
    private readonly redis: RedisService,
    @Inject(NOTIFICATION_PORT) private readonly notifications: NotificationPort,
    private readonly maintenant: () => number = Date.now,
  ) {}

  private cle(objet: ObjetCode, utilisateurId: string): string {
    return `otp:${objet}:${utilisateurId}`;
  }

  /** Crée un code, invalide le précédent et l'envoie sur le canal du destinataire. */
  async creerCode(dest: DestinataireCode, objet: ObjetCode): Promise<void> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const cle = this.cle(objet, dest.utilisateurId);
    await this.redis.client
      .multi()
      .del(cle)
      .hset(cle, {
        hash: empreinteCode(code).toString('hex'),
        expireLe: String(this.maintenant() + DUREE_CODE_S * 1000),
        essais: '0',
      })
      .expire(cle, CONSERVATION_S)
      .exec();
    await this.notifications.envoyerCode({
      destinataire: dest.adresse,
      canal: dest.canal,
      code,
      objet,
      langue: dest.langue,
    });
  }

  /**
   * Vérifie et consomme le code. Lève CODE_INVALIDE (incorrect, inconnu ou essais épuisés)
   * ou CODE_EXPIRE.
   */
  async verifierCode(
    utilisateurId: string,
    objet: ObjetCode,
    code: string,
  ): Promise<void> {
    const cle = this.cle(objet, utilisateurId);
    const enregistrement = await this.redis.client.hgetall(cle);
    if (!enregistrement.hash) throw new ErreurMetier('CODE_INVALIDE');

    if (Number(enregistrement.expireLe) <= this.maintenant()) {
      await this.redis.client.del(cle);
      throw new ErreurMetier('CODE_EXPIRE');
    }

    // L'essai est compté avant la comparaison : des requêtes simultanées ne dépassent pas le
    // plafond. La clé épuisée est gardée, sinon le compteur repartirait de zéro.
    const [[, essais]] = (await this.redis.client
      .multi()
      .hincrby(cle, 'essais', 1)
      .expire(cle, CONSERVATION_S)
      .exec()) as [[Error | null, number], unknown];
    if (essais > ESSAIS_MAX) throw new ErreurMetier('CODE_INVALIDE');

    const attendu = Buffer.from(enregistrement.hash, 'hex');
    if (!timingSafeEqual(attendu, empreinteCode(code)))
      throw new ErreurMetier('CODE_INVALIDE');

    // Usage unique, y compris face à deux requêtes simultanées : seule la première retire l'empreinte.
    const retire = await this.redis.client.hdel(cle, 'hash');
    if (retire !== 1) throw new ErreurMetier('CODE_INVALIDE');
  }
}
