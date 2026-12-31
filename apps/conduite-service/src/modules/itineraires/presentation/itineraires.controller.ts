import { Body, Controller, Header, HttpCode, Post } from '@nestjs/common';
import {
  type ItinerairesCalcules,
  ItinerairesService,
} from '../business/itineraires.service';
import { CalculItineraireDto } from './dto/calcul-itineraire.dto';

/** Route publique : la navigation reste disponible en mode invité (BF-AUTH-03). */
@Controller('api/v1/conduite/itineraires')
export class ItinerairesController {
  constructor(private readonly itineraires: ItinerairesService) {}

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  calculer(@Body() dto: CalculItineraireDto): Promise<ItinerairesCalcules> {
    return this.itineraires.calculer(dto);
  }
}
