import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentiteServiceController } from './identite-service.controller';
import { IdentiteServiceService } from './identite-service.service';
import { PasswordHasherService } from './password/password-hasher.service';
import { NotificationModule } from './notifications/notification.module';
import { VerificationModule } from './verification/verification.module';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/application/auth.service';
import { AuthJwksController } from './auth/auth-jwks.controller';
import { TokenService } from './auth/application/token.service';
import { SessionService } from './auth/application/session.service';
import { UsersRepository } from './auth/infrastructure/users.repository';
import { AccessTokenGuard } from './auth/guards/access-token.guard';
import { UserEntity } from './database/entities/user.entity';
import { SessionFamilyEntity } from './database/entities/session-family.entity';
import { RefreshTokenEntity } from './database/entities/refresh-token.entity';
import { AccessTokenEntity } from './database/entities/access-token.entity';
import { PasswordResetOperationEntity } from './database/entities/password-reset-operation.entity';
import { CreateIdentitySchema1764800000000 } from './database/migrations/1764800000000-CreateIdentitySchema';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => {
        const url = process.env.DATABASE_URL;

        if (!url) {
          throw new Error('DATABASE_URL est absente de la configuration.');
        }

        return {
          type: 'postgres' as const,
          url,
          entities: [
            UserEntity,
            SessionFamilyEntity,
            RefreshTokenEntity,
            AccessTokenEntity,
            PasswordResetOperationEntity,
          ],
          migrations: [CreateIdentitySchema1764800000000],
          migrationsRun: true,
          synchronize: false,
        };
      },
    }),
    TypeOrmModule.forFeature([
      UserEntity,
      SessionFamilyEntity,
      RefreshTokenEntity,
      AccessTokenEntity,
      PasswordResetOperationEntity,
    ]),
    NotificationModule,
    VerificationModule,
  ],
  controllers: [IdentiteServiceController, AuthController, AuthJwksController],
  providers: [
    IdentiteServiceService,
    PasswordHasherService,
    AuthService,
    UsersRepository,
    TokenService,
    SessionService,
    AccessTokenGuard,
  ],
})
export class IdentiteServiceModule {}
