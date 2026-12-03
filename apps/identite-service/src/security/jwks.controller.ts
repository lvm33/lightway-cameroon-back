import { Controller, Get, Header } from '@nestjs/common';
import { Public } from './auth.decorators';
import { TokenService } from './token.service';

@Public()
@Controller('.well-known')
export class JwksController {
  constructor(private readonly tokenService: TokenService) {}

  @Get('jwks.json')
  @Header('Cache-Control', 'public, max-age=3600')
  getJwks(): { keys: ReturnType<TokenService['getJwks']>['keys'] } {
    return this.tokenService.getJwks();
  }
}
