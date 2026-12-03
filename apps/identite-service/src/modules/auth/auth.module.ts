import { Module } from '@nestjs/common';
import { SecurityModule } from '../security/security.module';
import { TokensModule } from '../tokens/tokens.module';
import { UsersModule } from '../users/users.module';
import { VerificationModule } from '../verification/verification.module';
import { AuthService } from './business/auth.service';
import { GOOGLE_VERIFIER } from './business/google-verifier';
import { PasswordHasherService } from './business/password-hasher.service';
import { GoogleAuthLibraryVerifier } from './data-access/google-auth-library.verifier';
import { AuthController } from './presentation/auth.controller';

/** Inscription, vérification, connexion (identifiants et Google), session, mot de passe. */
@Module({
  imports: [UsersModule, TokensModule, VerificationModule, SecurityModule],
  controllers: [AuthController],
  providers: [
    PasswordHasherService,
    { provide: GOOGLE_VERIFIER, useClass: GoogleAuthLibraryVerifier },
    AuthService,
  ],
})
export class AuthModule {}
