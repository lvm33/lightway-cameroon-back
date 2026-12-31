import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { AppConfig, DatabaseConfig } from '../core/config/app-config';
import { validateEnvironment } from '../core/config/validate-environment';
import { optionsBaseDeDonnees } from '../core/database/database.options';
import { PasswordHasherService } from '../modules/auth/business/password-hasher.service';
import { NotificationModule } from '../modules/notification/notification.module';
import { JournalSecurite } from '../modules/security/audit/journal-securite.entity';
import { JOURNAL_SECURITE_REPOSITORY } from '../modules/security/audit/journal-securite.repository';
import { JournalSecuriteService } from '../modules/security/audit/journal-securite.service';
import { TypeOrmJournalSecuriteRepository } from '../modules/security/audit/typeorm-journal-securite.repository';
import { AmorcageSuperAdministrateurService } from '../modules/users/business/amorcage-super-administrateur.service';
import { INVITATION_REPOSITORY } from '../modules/users/business/invitation.repository';
import { InvitationService } from '../modules/users/business/invitation.service';
import { UTILISATEUR_REPOSITORY } from '../modules/users/business/utilisateur.repository';
import { InvitationAdmin } from '../modules/users/data-access/entities/invitation-admin.entity';
import { Utilisateur } from '../modules/users/data-access/entities/utilisateur.entity';
import { TypeOrmInvitationRepository } from '../modules/users/data-access/repositories/typeorm-invitation.repository';
import { TypeOrmUtilisateurRepository } from '../modules/users/data-access/repositories/typeorm-utilisateur.repository';

/**
 * Contexte minimal des commandes d'exploitation : PostgreSQL (migrations appliquées) et envoi
 * des e-mails, sans Redis, sans Consul et sans serveur HTTP.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => ({
        ...optionsBaseDeDonnees(
          config.getOrThrow<DatabaseConfig>('database'),
          true,
        ),
        // Une commande échoue vite si la base est injoignable, sans réessayer en boucle.
        retryAttempts: 1,
        retryDelay: 1000,
      }),
    }),
    TypeOrmModule.forFeature([Utilisateur, InvitationAdmin, JournalSecurite]),
    NotificationModule,
  ],
  providers: [
    { provide: UTILISATEUR_REPOSITORY, useClass: TypeOrmUtilisateurRepository },
    { provide: INVITATION_REPOSITORY, useClass: TypeOrmInvitationRepository },
    {
      provide: JOURNAL_SECURITE_REPOSITORY,
      useClass: TypeOrmJournalSecuriteRepository,
    },
    JournalSecuriteService,
    PasswordHasherService,
    InvitationService,
    AmorcageSuperAdministrateurService,
  ],
})
export class ComptesCliModule {}
