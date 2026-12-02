import { Module } from '@nestjs/common';
import { IdentiteServiceController } from './identite-service.controller';
import { IdentiteServiceService } from './identite-service.service';
import { PasswordHasherService } from './password/password-hasher.service';
import { NotificationModule } from './notifications/notification.module';

@Module({
  imports: [NotificationModule],
  controllers: [IdentiteServiceController],
  providers: [
    IdentiteServiceService,
    PasswordHasherService,
  ],
})
export class IdentiteServiceModule {}
