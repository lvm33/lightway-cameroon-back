import { Module } from '@nestjs/common';
import { IdentiteServiceController } from './identite-service.controller';
import { IdentiteServiceService } from './identite-service.service';
import { PasswordHasherService } from './password/password-hasher.service';
import { NotificationModule } from './notifications/notification.module';
import { VerificationModule } from './verification/verification.module';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/application/auth.service';

@Module({
  imports: [NotificationModule, VerificationModule],
  controllers: [IdentiteServiceController, AuthController],
  providers: [IdentiteServiceService, PasswordHasherService, AuthService],
})
export class IdentiteServiceModule {}
