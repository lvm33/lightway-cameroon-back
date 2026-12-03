import { Controller, Get, Header } from '@nestjs/common';
import { TokenService } from './application/token.service';

@Controller('.well-known')
export class AuthJwksController {
  constructor(private readonly tokens: TokenService) {}

  @Get('jwks.json')
  @Header('Cache-Control', 'public, max-age=3600')
  publier(): ReturnType<TokenService['obtenirJwks']> {
    return this.tokens.obtenirJwks();
  }
}
