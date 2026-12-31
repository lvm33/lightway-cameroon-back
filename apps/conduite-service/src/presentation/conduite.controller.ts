import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ConduiteService } from '../application/conduite.service';
import { ConductorJwtGuard } from '../security/conductor-jwt.guard';
import { RechercherDestinationsDto } from './dto/rechercher-destinations.dto';
import { RechercherLieuxCategorieDto } from './dto/rechercher-lieux-categorie.dto';
import { RechercherLieuxDto } from './dto/rechercher-lieux.dto';

const DEFAULT_LIMIT = 10;

@Controller('api/v1/conduite')
@UseGuards(ConductorJwtGuard)
export class ConduiteController {
  constructor(private readonly conduite: ConduiteService) {}

  @Get('lieux/recherche')
  searchPlaces(@Query() query: RechercherLieuxDto) {
    return this.conduite.searchPlaces(query.query, query.limit ?? DEFAULT_LIMIT);
  }

  @Post('destinations/recherche')
  @HttpCode(HttpStatus.OK)
  searchDestinations(@Body() body: RechercherDestinationsDto) {
    return this.conduite.searchDestinations(
      body.query,
      body.origin,
      body.limit ?? DEFAULT_LIMIT,
    );
  }

  @Post('lieux/categorie/recherche')
  @HttpCode(HttpStatus.OK)
  searchUsefulPlaces(@Body() body: RechercherLieuxCategorieDto) {
    return this.conduite.searchUsefulPlaces(
      body.category,
      body.origin,
      body.limit ?? DEFAULT_LIMIT,
    );
  }
}
