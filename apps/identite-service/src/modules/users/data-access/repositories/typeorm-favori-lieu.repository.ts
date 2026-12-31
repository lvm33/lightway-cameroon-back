import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { ErreurMetier } from '../../../../shared/erreurs/erreur-metier';
import type {
  FavoriLieuRepository,
  NouveauFavoriLieu,
} from '../../business/favori-lieu.repository';
import { FavoriLieu } from '../entities/favori-lieu.entity';

const CONTRAINTE_UNICITE = 'uq_favori_lieu_utilisateur_lieu';

@Injectable()
export class TypeOrmFavoriLieuRepository implements FavoriLieuRepository {
  constructor(
    @InjectRepository(FavoriLieu)
    private readonly repo: Repository<FavoriLieu>,
  ) {}

  listerParUtilisateur(utilisateurId: string): Promise<FavoriLieu[]> {
    return this.repo.find({
      where: { utilisateurId },
      order: { creeLe: 'DESC', id: 'ASC' },
    });
  }

  trouverParUtilisateurEtLieu(
    utilisateurId: string,
    placeId: string,
  ): Promise<FavoriLieu | null> {
    return this.repo.findOneBy({ utilisateurId, placeId });
  }

  trouverParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<FavoriLieu | null> {
    return this.repo.findOneBy({ id, utilisateurId });
  }

  async supprimerParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<boolean> {
    const resultat = await this.repo.delete({ id, utilisateurId });
    return (resultat.affected ?? 0) > 0;
  }

  async creer(donnees: NouveauFavoriLieu): Promise<FavoriLieu> {
    try {
      return await this.repo.save(this.repo.create(donnees));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { constraint?: string }).constraint ===
          CONTRAINTE_UNICITE
      ) {
        throw new ErreurMetier('FAVORI_DEJA_ENREGISTRE');
      }
      throw error;
    }
  }

  enregistrer(favori: FavoriLieu): Promise<FavoriLieu> {
    return this.repo.save(favori);
  }
}
