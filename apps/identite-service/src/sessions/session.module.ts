import { Module } from '@nestjs/common';
import { PersistenceModule } from '../infrastructure/persistence/persistence.module';
import { SecurityModule } from '../security/security.module';
import { SessionController } from './session.controller';
import { SessionService } from './session.service';

@Module({
  imports: [PersistenceModule, SecurityModule],
  controllers: [SessionController],
  providers: [SessionService],
})
export class SessionModule {}
