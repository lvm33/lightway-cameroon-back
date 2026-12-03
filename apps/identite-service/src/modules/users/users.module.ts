import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { COMPTE_LIE_REPOSITORY } from './business/compte-lie.repository';
import { UTILISATEUR_REPOSITORY } from './business/utilisateur.repository';
import { CompteLie } from './data-access/entities/compte-lie.entity';
import { Utilisateur } from './data-access/entities/utilisateur.entity';
import { TypeOrmCompteLieRepository } from './data-access/repositories/typeorm-compte-lie.repository';
import { TypeOrmUtilisateurRepository } from './data-access/repositories/typeorm-utilisateur.repository';

/**
 * Comptes et comptes liés. Jetons d'injection exposés :
 * UTILISATEUR_REPOSITORY (UtilisateurRepository) et COMPTE_LIE_REPOSITORY (CompteLieRepository).
 */
@Module({
  imports: [TypeOrmModule.forFeature([Utilisateur, CompteLie])],
  providers: [
    { provide: UTILISATEUR_REPOSITORY, useClass: TypeOrmUtilisateurRepository },
    { provide: COMPTE_LIE_REPOSITORY, useClass: TypeOrmCompteLieRepository },
  ],
  exports: [UTILISATEUR_REPOSITORY, COMPTE_LIE_REPOSITORY],
})
export class UsersModule {}
