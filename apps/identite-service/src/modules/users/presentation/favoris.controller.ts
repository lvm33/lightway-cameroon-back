import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { RequeteLightway } from '../../../shared/http/requete';
import { Roles } from '../../security/rbac/roles.decorator';
import { FavorisService } from '../business/favoris.service';
import {
  AjouterFavoriDto,
  RenommerFavoriDto,
  versFavoriLieuDto,
} from './dto/favoris.dto';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Roles('CONDUCTEUR')
@Controller('api/v1/users/me/favorites')
export class FavorisController {
  constructor(private readonly favoris: FavorisService) {}

  @Get()
  async lister(@Req() req: RequeteLightway) {
    const elements = await this.favoris.lister(this.utilisateurId(req));
    return { favorites: elements.map(versFavoriLieuDto) };
  }

  @Post()
  async ajouter(@Body() dto: AjouterFavoriDto, @Req() req: RequeteLightway) {
    return versFavoriLieuDto(
      await this.favoris.ajouter(this.utilisateurId(req), dto),
    );
  }

  @Patch(':id')
  async renommer(
    @Param('id') id: string,
    @Body() dto: RenommerFavoriDto,
    @Req() req: RequeteLightway,
  ) {
    if (!UUID.test(id)) throw new ErreurMetier('FAVORI_INTROUVABLE');
    return versFavoriLieuDto(
      await this.favoris.renommer(
        this.utilisateurId(req),
        id,
        dto.customName,
      ),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async supprimer(@Param('id') id: string, @Req() req: RequeteLightway) {
    if (!UUID.test(id)) throw new ErreurMetier('FAVORI_INTROUVABLE');
    await this.favoris.supprimer(this.utilisateurId(req), id);
  }

  private utilisateurId(req: RequeteLightway): string {
    if (!req.utilisateur) throw new ErreurMetier('NON_AUTHENTIFIE');
    return req.utilisateur.id;
  }
}
