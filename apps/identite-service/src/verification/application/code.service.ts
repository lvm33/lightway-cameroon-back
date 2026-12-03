import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import type { ObjetCode } from '../../notifications/domain/notification.types';
import type {
  CodeStorePort,
  ResultatReservationCode,
  ResultatVerificationCode,
} from '../domain/code.types';
import { CODE_HASH_SECRET, CODE_STORE } from '../verification.tokens';

const DUREE_CODE_SECONDES = 600;

@Injectable()
export class CodeService {
  constructor(
    @Inject(CODE_STORE) private readonly stockage: CodeStorePort,
    @Inject(CODE_HASH_SECRET) private readonly secret: string,
  ) {
    if (!secret || secret.length < 32) {
      throw new Error('CODE_HASH_SECRET doit contenir au moins 32 caractères.');
    }
  }

  async creerCode(
    identifiant: string,
    objet: ObjetCode,
  ): Promise<{ code: string; expireDans: number }> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const cle = this.creerCle(identifiant, objet);
    const empreinte = this.creerEmpreinte(identifiant, objet, code);

    await this.stockage.enregistrer(cle, empreinte, randomUUID());

    return { code, expireDans: DUREE_CODE_SECONDES };
  }

  async verifierCode(
    identifiant: string,
    objet: ObjetCode,
    code: string,
  ): Promise<ResultatVerificationCode> {
    if (!/^\d{6}$/.test(code)) {
      return 'INVALIDE';
    }

    const cle = this.creerCle(identifiant, objet);
    const empreinte = this.creerEmpreinte(identifiant, objet, code);

    return this.stockage.verifier(cle, empreinte);
  }

  async reserverCode(
    identifiant: string,
    objet: ObjetCode,
    code: string,
  ): Promise<ResultatReservationCode & { reservationId?: string }> {
    if (!/^\d{6}$/.test(code)) {
      return { resultat: 'INVALIDE' };
    }

    const cle = this.creerCle(identifiant, objet);
    const empreinte = this.creerEmpreinte(identifiant, objet, code);
    const reservationId = randomUUID();
    const resultat = await this.stockage.reserver(
      cle,
      empreinte,
      reservationId,
    );

    if (resultat.resultat !== 'VERIFIE') {
      return resultat;
    }

    return { ...resultat, reservationId };
  }

  async finaliserReservation(
    identifiant: string,
    objet: ObjetCode,
    operationId: string,
    reservationId: string,
  ): Promise<boolean> {
    return this.stockage.finaliserReservation(
      this.creerCle(identifiant, objet),
      operationId,
      reservationId,
    );
  }

  async libererReservation(
    identifiant: string,
    objet: ObjetCode,
    reservationId: string,
  ): Promise<boolean> {
    return this.stockage.libererReservation(
      this.creerCle(identifiant, objet),
      reservationId,
    );
  }

  private creerCle(identifiant: string, objet: ObjetCode): string {
    const identifiantHache = createHmac('sha256', this.secret)
      .update(`identifiant:${objet}:${identifiant}`)
      .digest('hex');

    return `verification:code:${objet}:${identifiantHache}`;
  }

  private creerEmpreinte(
    identifiant: string,
    objet: ObjetCode,
    code: string,
  ): string {
    return createHmac('sha256', this.secret)
      .update(`otp:${objet}:${identifiant}:${code}`)
      .digest('hex');
  }
}
