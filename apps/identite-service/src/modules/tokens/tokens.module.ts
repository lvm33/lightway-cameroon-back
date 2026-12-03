import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { AppConfig } from '../../core/config/app-config';
import { NettoyageJetonsService } from './business/nettoyage-jetons.service';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from './business/refresh-token.repository';
import { SigningKeysService } from './business/signing-keys.service';
import { TokenService } from './business/token.service';
import { RefreshToken } from './data-access/refresh-token.entity';
import { TypeOrmRefreshTokenRepository } from './data-access/typeorm-refresh-token.repository';
import { JwksController } from './presentation/jwks.controller';

/** Jetons d'accès RS256, jetons de rafraîchissement, JWKS. Ne dépend d'aucun autre module métier. */
@Module({
  imports: [TypeOrmModule.forFeature([RefreshToken])],
  controllers: [JwksController],
  providers: [
    SigningKeysService,
    NettoyageJetonsService,
    {
      provide: REFRESH_TOKEN_REPOSITORY,
      useClass: TypeOrmRefreshTokenRepository,
    },
    {
      provide: TokenService,
      inject: [SigningKeysService, REFRESH_TOKEN_REPOSITORY, ConfigService],
      useFactory: (
        cles: SigningKeysService,
        repo: RefreshTokenRepository,
        config: ConfigService<AppConfig, true>,
      ) => new TokenService(cles, repo, config),
    },
  ],
  exports: [TokenService, SigningKeysService],
})
export class TokensModule {}
