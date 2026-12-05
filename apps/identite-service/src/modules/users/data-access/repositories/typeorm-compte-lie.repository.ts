import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { CompteLieRepository } from '../../business/compte-lie.repository';
import type { Fournisseur } from '../../business/utilisateur';
import { CompteLie } from '../entities/compte-lie.entity';

@Injectable()
export class TypeOrmCompteLieRepository implements CompteLieRepository {
  constructor(
    @InjectRepository(CompteLie) private readonly repo: Repository<CompteLie>,
  ) {}

  trouver(
    fournisseur: Fournisseur,
    idFournisseur: string,
  ): Promise<CompteLie | null> {
    return this.repo.findOne({
      where: { fournisseur, idFournisseur },
      relations: { utilisateur: true },
    });
  }

  lier(donnees: {
    utilisateurId: string;
    fournisseur: Fournisseur;
    idFournisseur: string;
    email: string | null;
  }): Promise<CompteLie> {
    return this.repo.save(this.repo.create(donnees));
  }
}
