import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JournalSecuriteEntity } from '../database/entities/journal-securite.entity';
import { LimiteurTentatives } from './limiteur-tentatives.service';
import { JournalSecuriteService } from './journal-securite.service';
import { AccessTokenGuard } from './access-token.guard';
import { JwksController } from './jwks.controller';
import { TokenService } from './token.service';
import { SecurityAttemptsGuard } from './security-attempts.guard';
import { SecurityAttemptsInterceptor } from './security-attempts.interceptor';

@Module({
  imports: [TypeOrmModule.forFeature([JournalSecuriteEntity])],
  controllers: [JwksController],
  providers: [
    TokenService,
    AccessTokenGuard,
    LimiteurTentatives,
    JournalSecuriteService,
    SecurityAttemptsGuard,
    SecurityAttemptsInterceptor,
  ],
  exports: [
    TokenService,
    AccessTokenGuard,
    LimiteurTentatives,
    JournalSecuriteService,
    SecurityAttemptsGuard,
    SecurityAttemptsInterceptor,
  ],
})
export class SecurityModule {}
