import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JournalSecurite } from './audit/journal-securite.entity';
import { JOURNAL_SECURITE_REPOSITORY } from './audit/journal-securite.repository';
import { JournalSecuriteService } from './audit/journal-securite.service';
import { TypeOrmJournalSecuriteRepository } from './audit/typeorm-journal-securite.repository';
import { LimiteurTentatives } from './rate-limit/limiteur-tentatives.service';
import { RedisThrottlerStorage } from './rate-limit/redis-throttler.storage';

/** Limitation des tentatives, stockage du limiteur global, journal de sécurité. */
@Module({
  imports: [TypeOrmModule.forFeature([JournalSecurite])],
  providers: [
    LimiteurTentatives,
    RedisThrottlerStorage,
    JournalSecuriteService,
    {
      provide: JOURNAL_SECURITE_REPOSITORY,
      useClass: TypeOrmJournalSecuriteRepository,
    },
  ],
  exports: [LimiteurTentatives, RedisThrottlerStorage, JournalSecuriteService],
})
export class SecurityModule {}
