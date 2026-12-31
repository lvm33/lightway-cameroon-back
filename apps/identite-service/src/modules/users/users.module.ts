import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PasswordHasherService } from '../auth/business/password-hasher.service';
import { NotificationModule } from '../notification/notification.module';
import { SecurityModule } from '../security/security.module';
import { TokensModule } from '../tokens/tokens.module';
import { COMPTE_LIE_REPOSITORY } from './business/compte-lie.repository';
import { ConsentementLocalisationService } from './business/consentement-localisation.service';
import { FAVORI_LIEU_REPOSITORY } from './business/favori-lieu.repository';
import { FavorisService } from './business/favoris.service';
import { GestionComptesService } from './business/gestion-comptes.service';
import { INVITATION_REPOSITORY } from './business/invitation.repository';
import { InvitationService } from './business/invitation.service';
import { UTILISATEUR_REPOSITORY } from './business/utilisateur.repository';
import { CompteLie } from './data-access/entities/compte-lie.entity';
import { FavoriLieu } from './data-access/entities/favori-lieu.entity';
import { InvitationAdmin } from './data-access/entities/invitation-admin.entity';
import { Utilisateur } from './data-access/entities/utilisateur.entity';
import { TypeOrmCompteLieRepository } from './data-access/repositories/typeorm-compte-lie.repository';
import { TypeOrmFavoriLieuRepository } from './data-access/repositories/typeorm-favori-lieu.repository';
import { TypeOrmInvitationRepository } from './data-access/repositories/typeorm-invitation.repository';
import { TypeOrmUtilisateurRepository } from './data-access/repositories/typeorm-utilisateur.repository';
import { ComptesController } from './presentation/comptes.controller';
import { ConsentementLocalisationController } from './presentation/consentement-localisation.controller';
import { FavorisController } from './presentation/favoris.controller';
import { InvitationController } from './presentation/invitation.controller';

/**
 * Comptes, comptes liés et gestion des comptes par l'administration (/api/v1/users,
 * invitations des administrateurs). Jetons d'injection exposés :
 * UTILISATEUR_REPOSITORY (UtilisateurRepository) et COMPTE_LIE_REPOSITORY (CompteLieRepository).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Utilisateur, CompteLie, InvitationAdmin, FavoriLieu]),
    TokensModule,
    SecurityModule,
    NotificationModule,
  ],
  controllers: [
    ComptesController,
    ConsentementLocalisationController,
    FavorisController,
    InvitationController,
  ],
  providers: [
    { provide: UTILISATEUR_REPOSITORY, useClass: TypeOrmUtilisateurRepository },
    { provide: COMPTE_LIE_REPOSITORY, useClass: TypeOrmCompteLieRepository },
    { provide: FAVORI_LIEU_REPOSITORY, useClass: TypeOrmFavoriLieuRepository },
    { provide: INVITATION_REPOSITORY, useClass: TypeOrmInvitationRepository },
    PasswordHasherService,
    InvitationService,
    ConsentementLocalisationService,
    FavorisService,
    GestionComptesService,
  ],
  exports: [UTILISATEUR_REPOSITORY, COMPTE_LIE_REPOSITORY],
})
export class UsersModule {}
