import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DataSource, EntityManager, In, IsNull, MoreThan } from 'typeorm';
import { AccessTokenEntity } from '../../database/entities/access-token.entity';
import { PasswordResetOperationEntity } from '../../database/entities/password-reset-operation.entity';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { SessionFamilyEntity } from '../../database/entities/session-family.entity';
import { UserEntity, type UserRole } from '../../database/entities/user.entity';
import { SECURITY_STORE } from '../auth.tokens';
import { TokenService } from './token.service';
import type { SecurityStorePort } from '../domain/security-store.port';
import { Inject } from '@nestjs/common';

const DUREE_SESSION_JOURS = 30;
const DUREE_JETON_ACCES_SECONDES = 900;

export interface JetonsSession {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  utilisateur: {
    id: string;
    nom: string;
    prenom: string;
    role: UserRole;
    emailVerifie: boolean;
  };
  refreshToken: string;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly tokens: TokenService,
    @Inject(SECURITY_STORE)
    private readonly securityStore: SecurityStorePort,
  ) {}

  async creerSession(
    utilisateur: UserEntity,
    appareil: string,
  ): Promise<JetonsSession> {
    const maintenant = new Date();
    const expireSession = new Date(
      maintenant.getTime() + DUREE_SESSION_JOURS * 24 * 60 * 60 * 1000,
    );
    const famille = new SessionFamilyEntity();
    famille.id = randomUUID();
    famille.userId = utilisateur.id;
    famille.appareil = appareil;
    famille.createdAt = maintenant;
    famille.expiresAt = expireSession;
    famille.revokedAt = null;
    famille.revocationReason = null;

    const jetons = this.creerJetonsPourFamille(utilisateur, famille.id);
    const refreshToken = randomBytes(32).toString('base64url');
    const refreshTokenEntity = this.creerEntiteRefresh(
      famille.id,
      refreshToken,
      expireSession,
      maintenant,
    );

    await this.dataSource.transaction(async (manager) => {
      await manager.save(famille);
      await manager.save(refreshTokenEntity);
      await manager.save(
        this.creerEntiteAccess(famille.id, jetons.jti, jetons.expiresAt),
      );
    });

    return this.assemblerJetons(utilisateur, jetons.accessToken, refreshToken);
  }

  async rafraichir(refreshToken: string): Promise<JetonsSession> {
    const maintenant = new Date();
    const empreinte = this.hacherRefreshToken(refreshToken);
    const resultat = await this.dataSource.transaction(async (manager) => {
      const ancienJeton = await manager.findOne(RefreshTokenEntity, {
        where: { tokenHash: empreinte },
        lock: { mode: 'pessimistic_write' },
      });

      if (!ancienJeton) {
        return { type: 'INVALIDE' as const };
      }

      const famille = await manager.findOne(SessionFamilyEntity, {
        where: { id: ancienJeton.familyId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!famille) {
        return { type: 'INVALIDE' as const };
      }

      if (ancienJeton.usedAt) {
        const jtis = await this.revoquerFamilleDansTransaction(
          manager,
          famille.id,
          'REUTILISATION',
          maintenant,
        );
        return { type: 'REUTILISATION' as const, jtis };
      }

      if (
        famille.revokedAt ||
        famille.expiresAt <= maintenant ||
        ancienJeton.expiresAt <= maintenant
      ) {
        return { type: 'INVALIDE' as const };
      }

      const utilisateur = await manager.findOneBy(UserEntity, {
        id: famille.userId,
      });

      if (!utilisateur || utilisateur.statut !== 'ACTIF') {
        const jtis = await this.revoquerFamilleDansTransaction(
          manager,
          famille.id,
          'COMPTE_INACTIF',
          maintenant,
        );
        return { type: 'COMPTE_INACTIF' as const, jtis };
      }

      const nouveauRefreshToken = randomBytes(32).toString('base64url');
      const nouvelleEmpreinte = this.hacherRefreshToken(nouveauRefreshToken);
      const jetonAcces = this.creerJetonsPourFamille(utilisateur, famille.id);
      ancienJeton.usedAt = maintenant;
      ancienJeton.replacedByHash = nouvelleEmpreinte;
      await manager.save(ancienJeton);
      await manager.save(
        this.creerEntiteRefresh(
          famille.id,
          nouveauRefreshToken,
          famille.expiresAt,
          maintenant,
        ),
      );
      await manager.save(
        this.creerEntiteAccess(
          famille.id,
          jetonAcces.jti,
          jetonAcces.expiresAt,
        ),
      );

      return {
        type: 'RENOUVELE' as const,
        utilisateur,
        refreshToken: nouveauRefreshToken,
        accessToken: jetonAcces.accessToken,
      };
    });

    if (
      resultat.type === 'REUTILISATION' ||
      resultat.type === 'COMPTE_INACTIF'
    ) {
      await this.revoquerDansRedis(resultat.jtis);
    }

    if (resultat.type !== 'RENOUVELE') {
      throw this.erreurSessionExpiree();
    }

    return this.assemblerJetons(
      resultat.utilisateur,
      resultat.accessToken,
      resultat.refreshToken,
    );
  }

  async deconnecter(
    refreshToken: string | undefined,
    partout: boolean,
  ): Promise<void> {
    if (!refreshToken) {
      return;
    }

    const empreinte = this.hacherRefreshToken(refreshToken);
    const maintenant = new Date();
    const jtis = await this.dataSource.transaction(async (manager) => {
      const jeton = await manager.findOne(RefreshTokenEntity, {
        where: { tokenHash: empreinte },
        lock: { mode: 'pessimistic_write' },
      });

      if (!jeton) {
        return [];
      }

      const famille = await manager.findOneBy(SessionFamilyEntity, {
        id: jeton.familyId,
      });

      if (!famille) {
        return [];
      }

      if (!partout) {
        return this.revoquerFamilleDansTransaction(
          manager,
          famille.id,
          'DECONNEXION',
          maintenant,
        );
      }

      const familles = await manager.find(SessionFamilyEntity, {
        where: {
          userId: famille.userId,
          revokedAt: IsNull(),
          expiresAt: MoreThan(maintenant),
        },
      });
      const ids = familles.map((element) => element.id);

      if (ids.length === 0) {
        return [];
      }

      await manager.update(
        SessionFamilyEntity,
        { id: In(ids), revokedAt: IsNull() },
        { revokedAt: maintenant, revocationReason: 'DECONNEXION_GLOBALE' },
      );

      return this.revoquerJetonsAccesDansTransaction(manager, ids, maintenant);
    });

    await this.revoquerDansRedis(jtis);
  }

  async operationReinitialisationUtilisee(
    operationId: string,
  ): Promise<boolean> {
    return (
      (await this.dataSource
        .getRepository(PasswordResetOperationEntity)
        .countBy({
          operationId,
        })) > 0
    );
  }

  async reinitialiserMotDePasse(
    utilisateurId: string,
    operationId: string,
    empreinteMotDePasse: string,
  ): Promise<boolean> {
    const maintenant = new Date();
    const resultat = await this.dataSource.transaction(async (manager) => {
      const operation = await manager.findOneBy(PasswordResetOperationEntity, {
        operationId,
      });

      if (operation) {
        return { type: 'UTILISEE' as const, jtis: [] as string[] };
      }

      const utilisateur = await manager.findOneBy(UserEntity, {
        id: utilisateurId,
      });

      if (!utilisateur) {
        return { type: 'INTROUVABLE' as const, jtis: [] as string[] };
      }

      utilisateur.empreinteMotDePasse = empreinteMotDePasse;
      await manager.save(utilisateur);
      await manager.insert(PasswordResetOperationEntity, {
        operationId,
        userId: utilisateur.id,
      });

      const familles = await manager.find(SessionFamilyEntity, {
        where: {
          userId: utilisateur.id,
          revokedAt: IsNull(),
          expiresAt: MoreThan(maintenant),
        },
      });
      const ids = familles.map((famille) => famille.id);

      if (ids.length === 0) {
        return { type: 'TERMINEE' as const, jtis: [] as string[] };
      }

      await manager.update(
        SessionFamilyEntity,
        { id: In(ids), revokedAt: IsNull() },
        { revokedAt: maintenant, revocationReason: 'MOT_DE_PASSE_MODIFIE' },
      );

      return {
        type: 'TERMINEE' as const,
        jtis: await this.revoquerJetonsAccesDansTransaction(
          manager,
          ids,
          maintenant,
        ),
      };
    });

    if (resultat.type !== 'TERMINEE') {
      return false;
    }

    await this.revoquerDansRedis(resultat.jtis);
    return true;
  }

  async sessionEtJetonActifs(
    utilisateurId: string,
    familleId: string,
    jti: string,
  ): Promise<boolean> {
    const maintenant = new Date();
    const [famille, jeton] = await Promise.all([
      this.dataSource.getRepository(SessionFamilyEntity).findOne({
        where: {
          id: familleId,
          userId: utilisateurId,
          revokedAt: IsNull(),
          expiresAt: MoreThan(maintenant),
        },
      }),
      this.dataSource.getRepository(AccessTokenEntity).findOne({
        where: {
          jti,
          familyId: familleId,
          revokedAt: IsNull(),
          expiresAt: MoreThan(maintenant),
        },
      }),
    ]);

    if (!famille || !jeton) {
      return false;
    }

    return !(await this.securityStore.jetonAccesRevoque(jti));
  }

  private creerJetonsPourFamille(utilisateur: UserEntity, familleId: string) {
    return this.tokens.creerJetonAcces(utilisateur, familleId);
  }

  private creerEntiteRefresh(
    familleId: string,
    refreshToken: string,
    expireAt: Date,
    maintenant: Date,
  ): RefreshTokenEntity {
    const jeton = new RefreshTokenEntity();
    jeton.id = randomUUID();
    jeton.familyId = familleId;
    jeton.tokenHash = this.hacherRefreshToken(refreshToken);
    jeton.createdAt = maintenant;
    jeton.expiresAt = expireAt;
    jeton.usedAt = null;
    jeton.replacedByHash = null;
    return jeton;
  }

  private creerEntiteAccess(
    familleId: string,
    jti: string,
    expiresAt: Date,
  ): AccessTokenEntity {
    const jeton = new AccessTokenEntity();
    jeton.jti = jti;
    jeton.familyId = familleId;
    jeton.expiresAt = expiresAt;
    jeton.revokedAt = null;
    return jeton;
  }

  private async revoquerFamilleDansTransaction(
    manager: EntityManager,
    familleId: string,
    raison: string,
    maintenant: Date,
  ): Promise<string[]> {
    await manager.update(
      SessionFamilyEntity,
      { id: familleId, revokedAt: IsNull() },
      { revokedAt: maintenant, revocationReason: raison },
    );

    return this.revoquerJetonsAccesDansTransaction(
      manager,
      [familleId],
      maintenant,
    );
  }

  private async revoquerJetonsAccesDansTransaction(
    manager: EntityManager,
    famillesIds: string[],
    maintenant: Date,
  ): Promise<string[]> {
    const jetons = await manager.find(AccessTokenEntity, {
      where: {
        familyId: In(famillesIds),
        revokedAt: IsNull(),
        expiresAt: MoreThan(maintenant),
      },
    });

    if (jetons.length === 0) {
      return [];
    }

    await manager.update(
      AccessTokenEntity,
      { jti: In(jetons.map((jeton) => jeton.jti)) },
      { revokedAt: maintenant },
    );

    return jetons.map((jeton) => jeton.jti);
  }

  private async revoquerDansRedis(jtis: string[]): Promise<void> {
    for (const jti of jtis) {
      try {
        await this.securityStore.revoquerJetonAcces(
          jti,
          DUREE_JETON_ACCES_SECONDES,
        );
      } catch (erreur) {
        const detail =
          erreur instanceof Error ? erreur.message : 'Erreur inconnue';
        this.logger.error(
          `La révocation Redis du jeton ${jti} a échoué; la révocation PostgreSQL reste active.`,
          detail,
        );
      }
    }
  }

  private assemblerJetons(
    utilisateur: UserEntity,
    accessToken: string,
    refreshToken: string,
  ): JetonsSession {
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: DUREE_JETON_ACCES_SECONDES,
      utilisateur: {
        id: utilisateur.id,
        nom: utilisateur.nom,
        prenom: utilisateur.prenom,
        role: utilisateur.role,
        emailVerifie: utilisateur.emailVerifie,
      },
      refreshToken,
    };
  }

  private hacherRefreshToken(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }

  private erreurSessionExpiree(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'SESSION_EXPIREE',
      message: 'Votre session a expiré. Reconnectez-vous.',
    });
  }
}
