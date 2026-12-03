import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CompteLieEntity,
  RefreshTokenEntity,
  UtilisateurEntity,
} from '../../database/entities';
import {
  COMPTE_LIE_REPOSITORY,
  REFRESH_TOKEN_REPOSITORY,
  UTILISATEUR_REPOSITORY,
} from './repository-tokens';
import { TypeOrmCompteLieRepository } from './typeorm-compte-lie.repository';
import { TypeOrmRefreshTokenRepository } from './typeorm-refresh-token.repository';
import { TypeOrmUtilisateurRepository } from './typeorm-utilisateur.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UtilisateurEntity,
      CompteLieEntity,
      RefreshTokenEntity,
    ]),
  ],
  providers: [
    {
      provide: UTILISATEUR_REPOSITORY,
      useClass: TypeOrmUtilisateurRepository,
    },
    {
      provide: COMPTE_LIE_REPOSITORY,
      useClass: TypeOrmCompteLieRepository,
    },
    {
      provide: REFRESH_TOKEN_REPOSITORY,
      useClass: TypeOrmRefreshTokenRepository,
    },
  ],
  exports: [
    UTILISATEUR_REPOSITORY,
    COMPTE_LIE_REPOSITORY,
    REFRESH_TOKEN_REPOSITORY,
  ],
})
export class PersistenceModule {}
