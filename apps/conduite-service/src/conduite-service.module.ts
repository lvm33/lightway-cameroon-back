import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConsulModule } from '@app/consul';
import { ConduiteService } from './application/conduite.service';
import { validateConduiteEnvironment } from './config/conduite-config';
import { GEOCODING_PORT } from './domain/geocoding.port';
import { ROUTING_PORT } from './domain/routing.port';
import { HereGeocodingAdapter } from './infrastructure/here/here-geocoding.adapter';
import { HereRoutingAdapter } from './infrastructure/here/here-routing.adapter';
import { ConduiteController } from './presentation/conduite.controller';
import { ConductorJwtGuard } from './security/conductor-jwt.guard';
import { ProblemDetailsFilter } from './shared/http/problem-details.filter';
import { createValidationPipe } from './shared/http/validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateConduiteEnvironment,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    ConsulModule.forRoot({
      serviceName: 'conduite-service',
      defaultPort: 3003,
      tags: ['conduite', 'lieux'],
    }),
  ],
  controllers: [ConduiteController],
  providers: [
    ConduiteService,
    ConductorJwtGuard,
    { provide: GEOCODING_PORT, useClass: HereGeocodingAdapter },
    { provide: ROUTING_PORT, useClass: HereRoutingAdapter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
  ],
})
export class ConduiteServiceModule {}
