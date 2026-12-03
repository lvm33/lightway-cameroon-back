import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  createPublicKey,
  createSign,
  createVerify,
  randomUUID,
} from 'node:crypto';
import type { UserRole } from '../../database/entities/user.entity';

const DUREE_JETON_ACCES_SECONDES = 900;

export interface ClaimsJetonAcces {
  sub: string;
  role: UserRole;
  sid: string;
  iss: 'lightway-identite';
  aud: 'lightway-api';
  iat: number;
  exp: number;
  jti: string;
}

export interface JetonAccesSigne {
  accessToken: string;
  jti: string;
  expiresAt: Date;
}

interface EnteteJwt {
  alg?: unknown;
  typ?: unknown;
  kid?: unknown;
}

@Injectable()
export class TokenService {
  creerJetonAcces(
    utilisateur: { id: string; role: UserRole },
    idFamille: string,
  ): JetonAccesSigne {
    const clePrivee = this.obtenirClePrivee();
    const maintenant = Math.floor(Date.now() / 1000);
    const jti = randomUUID();
    const claims: ClaimsJetonAcces = {
      sub: utilisateur.id,
      role: utilisateur.role,
      sid: idFamille,
      iss: 'lightway-identite',
      aud: 'lightway-api',
      iat: maintenant,
      exp: maintenant + DUREE_JETON_ACCES_SECONDES,
      jti,
    };
    const entete = Buffer.from(
      JSON.stringify({
        alg: 'RS256',
        typ: 'JWT',
        kid: this.obtenirKidActif(),
      }),
    ).toString('base64url');
    const contenu = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const donnees = `${entete}.${contenu}`;
    const signature = createSign('RSA-SHA256')
      .update(donnees)
      .sign(clePrivee, 'base64url');

    return {
      accessToken: `${donnees}.${signature}`,
      jti,
      expiresAt: new Date(claims.exp * 1000),
    };
  }

  verifierJetonAcces(jeton: string): ClaimsJetonAcces {
    const parties = jeton.split('.');

    if (parties.length !== 3 || parties.some((partie) => !partie)) {
      throw this.erreurJetonInvalide();
    }

    let entete: EnteteJwt;
    let claims: Partial<ClaimsJetonAcces>;

    try {
      entete = JSON.parse(
        Buffer.from(parties[0], 'base64url').toString('utf8'),
      ) as EnteteJwt;
      claims = JSON.parse(
        Buffer.from(parties[1], 'base64url').toString('utf8'),
      ) as Partial<ClaimsJetonAcces>;
    } catch {
      throw this.erreurJetonInvalide();
    }

    if (
      entete.alg !== 'RS256' ||
      entete.typ !== 'JWT' ||
      typeof entete.kid !== 'string'
    ) {
      throw this.erreurJetonInvalide();
    }

    const clePublique = this.obtenirClesPubliques().get(entete.kid);

    if (!clePublique) {
      throw this.erreurJetonInvalide();
    }

    const verificateur = createVerify('RSA-SHA256');
    verificateur.update(`${parties[0]}.${parties[1]}`);
    verificateur.end();

    let signatureValide = false;
    try {
      signatureValide = verificateur.verify(
        clePublique,
        parties[2],
        'base64url',
      );
    } catch {
      throw this.erreurJetonInvalide();
    }

    const maintenant = Math.floor(Date.now() / 1000);

    if (
      !signatureValide ||
      typeof claims.sub !== 'string' ||
      typeof claims.sid !== 'string' ||
      typeof claims.jti !== 'string' ||
      !this.estRole(claims.role) ||
      claims.iss !== 'lightway-identite' ||
      claims.aud !== 'lightway-api' ||
      typeof claims.iat !== 'number' ||
      typeof claims.exp !== 'number' ||
      claims.iat > maintenant ||
      claims.exp <= maintenant
    ) {
      throw this.erreurJetonInvalide();
    }

    return claims as ClaimsJetonAcces;
  }

  obtenirJwks(): {
    keys: Array<{
      kty: string;
      n: string;
      e: string;
      kid: string;
      use: 'sig';
      alg: 'RS256';
    }>;
  } {
    const cles = this.obtenirClesPubliques();

    return {
      keys: Array.from(cles.entries(), ([kid, cle]) => {
        const jwk = createPublicKey(cle).export({ format: 'jwk' });

        if (typeof jwk.n !== 'string' || typeof jwk.e !== 'string') {
          throw new Error(
            `La clé publique ${kid} n'est pas une clé RSA valide.`,
          );
        }

        return {
          kty: 'RSA',
          n: jwk.n,
          e: jwk.e,
          kid,
          use: 'sig',
          alg: 'RS256',
        };
      }),
    };
  }

  private obtenirKidActif(): string {
    const kid = process.env.JWT_KEY_ID ?? 'active';

    if (!/^[A-Za-z0-9._-]{1,64}$/.test(kid)) {
      throw new Error('JWT_KEY_ID doit identifier une clé valide.');
    }

    return kid;
  }

  private obtenirClePrivee(): string {
    const cle = process.env.JWT_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (!cle) {
      throw new Error('JWT_PRIVATE_KEY est absente de la configuration.');
    }

    return cle;
  }

  private obtenirClesPubliques(): Map<string, string> {
    const kidActif = this.obtenirKidActif();
    const clePrivee = this.obtenirClePrivee();
    const cleActive = createPublicKey(clePrivee)
      .export({ type: 'spki', format: 'pem' })
      .toString();
    const cles = new Map<string, string>([[kidActif, cleActive]]);
    const clesPrecedentes = process.env.JWT_PUBLIC_KEYS;

    if (!clesPrecedentes) {
      return cles;
    }

    let configuration: unknown;
    try {
      configuration = JSON.parse(clesPrecedentes);
    } catch {
      throw new Error('JWT_PUBLIC_KEYS doit être un objet JSON valide.');
    }

    if (
      typeof configuration !== 'object' ||
      configuration === null ||
      Array.isArray(configuration)
    ) {
      throw new Error('JWT_PUBLIC_KEYS doit être un objet JSON de clés PEM.');
    }

    for (const [kid, cle] of Object.entries(configuration)) {
      if (
        !/^[A-Za-z0-9._-]{1,64}$/.test(kid) ||
        typeof cle !== 'string' ||
        !cle.includes('BEGIN PUBLIC KEY')
      ) {
        throw new Error(`La clé publique JWT ${kid} est invalide.`);
      }
      if (kid !== kidActif) {
        cles.set(kid, cle.replace(/\\n/g, '\n'));
      }
    }

    return cles;
  }

  private estRole(role: unknown): role is UserRole {
    return (
      role === 'CONDUCTEUR' ||
      role === 'ADMINISTRATEUR' ||
      role === 'SUPER_ADMINISTRATEUR'
    );
  }

  private erreurJetonInvalide(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'JETON_INVALIDE',
      message: 'Jeton d’accès invalide ou expiré.',
    });
  }
}
