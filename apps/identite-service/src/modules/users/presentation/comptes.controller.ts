import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import { adresseIp, type RequeteLightway } from '../../../shared/http/requete';
import { Roles } from '../../security/rbac/roles.decorator';
import { GestionComptesService } from '../business/gestion-comptes.service';
import {
  CreationAdministrateurDto,
  ListeUtilisateursQuery,
  ModificationUtilisateurDto,
  SuspensionDto,
  type UtilisateurAdminDto,
  versUtilisateurAdmin,
} from './dto/comptes.dto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAILLE_PAR_DEFAUT = 20;

/** Identifiant de chemin : un UUID mal formé désigne un compte inexistant (404). */
function idValide(id: string): string {
  if (!UUID.test(id)) throw new ErreurMetier('UTILISATEUR_INTROUVABLE');
  return id;
}

function acteur(req: RequeteLightway): string {
  if (!req.utilisateur) throw new ErreurMetier('NON_AUTHENTIFIE');
  return req.utilisateur.id;
}

/**
 * Gestion des comptes depuis l'administration web (contrat docs/api/openapi.yaml, /users).
 * Les gardes globales exigent un jeton d'administrateur ; GestionComptesService applique
 * ensuite les règles fines (super-administrateur, dernier super-administrateur, soi-même).
 */
@Roles('ADMINISTRATEUR', 'SUPER_ADMINISTRATEUR')
@Controller('api/v1/users')
export class ComptesController {
  constructor(private readonly comptes: GestionComptesService) {}

  @Get()
  async lister(
    @Query() query: ListeUtilisateursQuery,
    @Req() req: RequeteLightway,
  ) {
    const page = query.page ?? 1;
    const taille = query.taille ?? TAILLE_PAR_DEFAUT;
    const resultat = await this.comptes.lister(acteur(req), {
      roles: query.role ? [query.role] : undefined,
      statut: query.statut,
      recherche: query.recherche,
      page,
      taille,
    });
    return {
      elements: resultat.elements.map(versUtilisateurAdmin),
      total: resultat.total,
      page,
      taille,
    };
  }

  @Get(':id')
  async lire(
    @Param('id') id: string,
    @Req() req: RequeteLightway,
  ): Promise<UtilisateurAdminDto> {
    return versUtilisateurAdmin(
      await this.comptes.lire(acteur(req), idValide(id)),
    );
  }

  @Post()
  @Roles('SUPER_ADMINISTRATEUR')
  async creer(
    @Body() dto: CreationAdministrateurDto,
    @Req() req: RequeteLightway,
  ) {
    const { utilisateur, invitationEnvoyee } =
      await this.comptes.creerAdministrateur(acteur(req), dto, adresseIp(req));
    return {
      utilisateur: versUtilisateurAdmin(utilisateur),
      invitationEnvoyee,
    };
  }

  @Patch(':id')
  async modifier(
    @Param('id') id: string,
    @Body() dto: ModificationUtilisateurDto,
    @Req() req: RequeteLightway,
  ): Promise<UtilisateurAdminDto> {
    return versUtilisateurAdmin(
      await this.comptes.modifier(
        acteur(req),
        idValide(id),
        dto,
        adresseIp(req),
      ),
    );
  }

  @Post(':id/suspension')
  @HttpCode(200)
  async suspendre(
    @Param('id') id: string,
    @Body() dto: SuspensionDto,
    @Req() req: RequeteLightway,
  ): Promise<UtilisateurAdminDto> {
    return versUtilisateurAdmin(
      await this.comptes.suspendre(
        acteur(req),
        idValide(id),
        dto.motif,
        adresseIp(req),
      ),
    );
  }

  @Post(':id/reactivation')
  @HttpCode(200)
  async reactiver(
    @Param('id') id: string,
    @Req() req: RequeteLightway,
  ): Promise<UtilisateurAdminDto> {
    return versUtilisateurAdmin(
      await this.comptes.reactiver(acteur(req), idValide(id), adresseIp(req)),
    );
  }

  @Post(':id/invitation')
  @Roles('SUPER_ADMINISTRATEUR')
  @HttpCode(202)
  async renvoyerInvitation(
    @Param('id') id: string,
    @Req() req: RequeteLightway,
  ) {
    return {
      invitationEnvoyee: await this.comptes.renvoyerInvitation(
        acteur(req),
        idValide(id),
        adresseIp(req),
      ),
    };
  }

  @Delete(':id')
  @HttpCode(204)
  async supprimer(
    @Param('id') id: string,
    @Req() req: RequeteLightway,
  ): Promise<void> {
    await this.comptes.supprimer(acteur(req), idValide(id), adresseIp(req));
  }
}
