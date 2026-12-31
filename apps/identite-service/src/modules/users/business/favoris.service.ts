import { Inject, Injectable } from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import {
  FAVORI_LIEU_REPOSITORY,
  type FavoriLieuRepository,
} from './favori-lieu.repository';

export interface AjouterFavoriLieu {
  placeId: string;
  customName: string;
  name: string;
  address: string;
  coordinates: { latitude: number; longitude: number };
  category?: string;
}

@Injectable()
export class FavorisService {
  constructor(
    @Inject(FAVORI_LIEU_REPOSITORY)
    private readonly favoris: FavoriLieuRepository,
  ) {}

  lister(utilisateurId: string) {
    return this.favoris.listerParUtilisateur(utilisateurId);
  }

  async ajouter(utilisateurId: string, entree: AjouterFavoriLieu) {
    const existant = await this.favoris.trouverParUtilisateurEtLieu(
      utilisateurId,
      entree.placeId,
    );
    if (existant) throw new ErreurMetier('FAVORI_DEJA_ENREGISTRE');

    return this.favoris.creer({
      utilisateurId,
      placeId: entree.placeId,
      customName: entree.customName,
      name: entree.name,
      address: entree.address,
      latitude: entree.coordinates.latitude,
      longitude: entree.coordinates.longitude,
      category: entree.category ?? null,
    });
  }

  async renommer(
    utilisateurId: string,
    favoriId: string,
    customName: string,
  ) {
    const favori = await this.favoris.trouverParIdEtUtilisateur(
      favoriId,
      utilisateurId,
    );
    if (!favori) throw new ErreurMetier('FAVORI_INTROUVABLE');
    favori.customName = customName;
    return this.favoris.enregistrer(favori);
  }

  async supprimer(utilisateurId: string, favoriId: string): Promise<void> {
    const supprime = await this.favoris.supprimerParIdEtUtilisateur(
      favoriId,
      utilisateurId,
    );
    if (!supprime) throw new ErreurMetier('FAVORI_INTROUVABLE');
  }
}
