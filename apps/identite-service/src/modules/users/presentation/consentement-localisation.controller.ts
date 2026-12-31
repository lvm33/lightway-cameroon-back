import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { RequeteLightway } from '../../../shared/http/requete';
import { Roles } from '../../security/rbac/roles.decorator';
import { ConsentementLocalisationService } from '../business/consentement-localisation.service';
import { ModifierConsentementLocalisationDto } from './dto/consentement-localisation.dto';

@Roles('CONDUCTEUR')
@Controller('api/v1/users/me/location-consent')
export class ConsentementLocalisationController {
  constructor(
    private readonly consentement: ConsentementLocalisationService,
  ) {}

  @Get()
  lire(@Req() req: RequeteLightway) {
    return this.consentement.lire(this.utilisateurId(req));
  }

  @Patch()
  definir(
    @Body() dto: ModifierConsentementLocalisationDto,
    @Req() req: RequeteLightway,
  ) {
    return this.consentement.definir(
      this.utilisateurId(req),
      dto.consentementLocalisation,
    );
  }

  private utilisateurId(req: RequeteLightway): string {
    if (!req.utilisateur) throw new ErreurMetier('NON_AUTHENTIFIE');
    return req.utilisateur.id;
  }
}
