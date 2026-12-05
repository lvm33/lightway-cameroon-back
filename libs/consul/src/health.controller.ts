import { Controller, Get, Header } from '@nestjs/common';

/** Sonde de vivacité appelée par Consul : le processus répond. */
@Controller('health')
export class HealthController {
  @Get('live')
  @Header('Cache-Control', 'no-store')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
