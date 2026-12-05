import { Controller, Get, Param } from '@nestjs/common';
import { DiscoveryService } from './discovery.service';

/** API interne de consultation du registre (supervision des services). */
@Controller('api/v1/discovery')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  /** État du registre lui-même (agent Consul joignable, leader élu). */
  @Get('status')
  status() {
    return this.discovery.registryStatus();
  }

  /** Services enregistrés avec un résumé de leur santé. */
  @Get('services')
  services() {
    return this.discovery.services();
  }

  /** Instances d'un service et détail de leurs sondes. */
  @Get('services/:name')
  service(@Param('name') name: string) {
    return this.discovery.service(name);
  }
}
