import type { FavoriLieu } from '../data-access/entities/favori-lieu.entity';

export const FAVORI_LIEU_REPOSITORY = Symbol('FAVORI_LIEU_REPOSITORY');

export interface NouveauFavoriLieu {
  utilisateurId: string;
  placeId: string;
  customName: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  category: string | null;
}

export interface FavoriLieuRepository {
  listerParUtilisateur(utilisateurId: string): Promise<FavoriLieu[]>;
  trouverParUtilisateurEtLieu(
    utilisateurId: string,
    placeId: string,
  ): Promise<FavoriLieu | null>;
  trouverParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<FavoriLieu | null>;
  supprimerParIdEtUtilisateur(id: string, utilisateurId: string): Promise<boolean>;
  creer(donnees: NouveauFavoriLieu): Promise<FavoriLieu>;
  enregistrer(favori: FavoriLieu): Promise<FavoriLieu>;
}
