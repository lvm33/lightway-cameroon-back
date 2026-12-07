import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, QueryFailedError, Repository } from 'typeorm';
import { ErreurMetier } from '../../../../shared/erreurs/erreur-metier';
import type {
  FiltreUtilisateurs,
  NouvelUtilisateur,
  PageUtilisateurs,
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

  async rechercher(filtre: FiltreUtilisateurs): Promise<PageUtilisateurs> {
    const q = this.repo.createQueryBuilder('u');
    if (filtre.statut) q.andWhere('u.statut = :statut', filtre);
    else q.andWhere("u.statut <> 'SUPPRIME'");
    if (filtre.roles?.length) q.andWhere('u.role IN (:...roles)', filtre);
    if (filtre.rolesExclus?.length)
      q.andWhere('u.role NOT IN (:...rolesExclus)', filtre);
    const texte = filtre.recherche?.trim();
    if (texte) {
      // Les caractères spéciaux de LIKE saisis par l'utilisateur sont cherchés tels quels.
      const motif = `%${texte.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      q.andWhere(
        '(u.nom ILIKE :motif OR u.prenom ILIKE :motif OR u.email ILIKE :motif OR u.telephone ILIKE :motif)',
        { motif },
      );
    }
    const [elements, total] = await q
      .orderBy('u.cree_le', 'DESC')
      .addOrderBy('u.id', 'ASC')
      .skip((filtre.page - 1) * filtre.taille)
      .take(filtre.taille)
      .getManyAndCount();
    return { elements, total };
  }

  compterSuperAdministrateursActifs(): Promise<number> {
    return this.repo.countBy({ role: 'SUPER_ADMINISTRATEUR', statut: 'ACTIF' });
  }

  existeSuperAdministrateur(): Promise<boolean> {
    return this.repo.existsBy({
      role: 'SUPER_ADMINISTRATEUR',
      statut: Not('SUPPRIME'),
    });
  }
}
