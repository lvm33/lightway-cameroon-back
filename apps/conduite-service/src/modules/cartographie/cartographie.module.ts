import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../core/config/app-config';
import { MOTEUR_ROUTAGE } from './business/moteur-routage.port';
import {
  OSRM_CONFIG,
  OsrmAdapter,
  type OsrmConfig,
} from './data-access/osrm.adapter';

@Module({
  providers: [
    {
      provide: OSRM_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) =>
        config.getOrThrow<OsrmConfig>('osrm'),
    },
    { provide: MOTEUR_ROUTAGE, useClass: OsrmAdapter },
  ],
  exports: [MOTEUR_ROUTAGE],
})
export class CartographieModule {}
