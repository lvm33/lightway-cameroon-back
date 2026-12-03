import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { ErreurMetier } from '../../../../shared/erreurs/erreur-metier';
import type {
  NouvelUtilisateur,
  UtilisateurRepository,
} from '../../business/utilisateur.repository';
import { Utilisateur } from '../entities/utilisateur.entity';

const VIOLATION_UNICITE = '23505';

@Injectable()
export class TypeOrmUtilisateurRepository implements UtilisateurRepository {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly repo: Repository<Utilisateur>,
  ) {}

  trouverParId(id: string): Promise<Utilisateur | null> {
    return this.repo.findOneBy({ id });
  }

  trouverParIdentifiant(identifiant: string): Promise<Utilisateur | null> {
    return identifiant.includes('@')
      ? this.repo.findOneBy({ email: identifiant })
      : this.repo.findOneBy({ telephone: identifiant });
  }

  async creer(donnees: NouvelUtilisateur): Promise<Utilisateur> {
    try {
      return await this.repo.save(this.repo.create(donnees));
    } catch (error) {
      // Deux inscriptions simultanées : l'index unique tranche.
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === VIOLATION_UNICITE
      ) {
        throw new ErreurMetier('IDENTIFIANT_EXISTANT');
      }
      throw error;
    }
  }

  enregistrer(utilisateur: Utilisateur): Promise<Utilisateur> {
    return this.repo.save(utilisateur);
  }
}
