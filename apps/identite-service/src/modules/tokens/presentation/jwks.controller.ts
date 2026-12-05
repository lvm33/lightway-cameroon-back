import { Controller, Get, Header } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../security/rbac/public.decorator';
import { type Jwk, SigningKeysService } from '../business/signing-keys.service';

/** Clés publiques utilisées par les autres microservices pour vérifier les jetons d'accès. */
@Controller('.well-known')
export class JwksController {
  constructor(private readonly cles: SigningKeysService) {}

  @Public()
  @SkipThrottle()
  @Get('jwks.json')
  @Header('Cache-Control', 'public, max-age=3600')
  jwks(): { keys: Jwk[] } {
    return this.cles.jwks();
  }
}
