import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { AuthService } from './application/auth.service';

@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  inscrire(@Body() dto: any, @Req() req: { ip?: string }) {
    return this.authService.inscrire(dto, req.ip ?? 'inconnu');
  }

  @Post('verify')
  verifier(@Body() dto: any) {
    return this.authService.verifier(dto);
  }

  @Post('verify/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  renvoyerCode(@Body() dto: any) {
    return this.authService.renvoyerCode(dto);
  }
}
