import { Controller, Get } from '@nestjs/common';
import { IdentiteServiceService } from './identite-service.service';

@Controller()
export class IdentiteServiceController {
  constructor(private readonly identiteServiceService: IdentiteServiceService) {}

  @Get()
  getHello(): string {
    return this.identiteServiceService.getHello();
  }
}
