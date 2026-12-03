import { Module } from '@nestjs/common';
import { CodeService } from './application/code.service';
import { RedisCodeStoreAdapter } from './infrastructure/redis-code-store.adapter';
import { RedisConnection } from './infrastructure/redis-connection';
import { RedisSecurityStoreAdapter } from '../auth/infrastructure/redis-security-store.adapter';
import { CODE_HASH_SECRET, CODE_STORE } from './verification.tokens';
import { SECURITY_STORE } from '../auth/auth.tokens';

@Module({
  providers: [
    CodeService,
    RedisConnection,
    RedisCodeStoreAdapter,
    RedisSecurityStoreAdapter,
    {
      provide: CODE_STORE,
      useExisting: RedisCodeStoreAdapter,
    },
    {
      provide: SECURITY_STORE,
      useExisting: RedisSecurityStoreAdapter,
    },
    {
      provide: CODE_HASH_SECRET,
      useFactory: (): string => {
        const secret = process.env.CODE_HASH_SECRET;

        if (!secret || secret.length < 32) {
          throw new Error(
            'La variable CODE_HASH_SECRET doit être définie et contenir au moins 32 caractères.',
          );
        }

        return secret;
      },
    },
  ],
  exports: [CodeService, SECURITY_STORE],
})
export class VerificationModule {}
