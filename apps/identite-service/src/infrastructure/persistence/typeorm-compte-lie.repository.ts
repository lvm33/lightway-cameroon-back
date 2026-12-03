import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompteLieEntity } from '../../database/entities/compte-lie.entity';
import { Fournisseur } from '../../domain/models/auth-enums';
import { CompteLie } from '../../domain/models/compte-lie';
import { Utilisateur } from '../../domain/models/utilisateur';
import { CompteLieRepository } from '../../domain/repositories/compte-lie.repository';
import { CompteLieMapper } from './mappers/compte-lie.mapper';

@Injectable()
export class TypeOrmCompteLieRepository implements CompteLieRepository {
  constructor(
    @InjectRepository(CompteLieEntity)
    private readonly repository: Repository<CompteLieEntity>,
  ) {}

  async trouver(
    fournisseur: Fournisseur,
    idFournisseur: string,
  ): Promise<CompteLie | null> {
    const entity = await this.repository.findOne({
      where: { fournisseur, idFournisseur },
    });

    return entity ? CompteLieMapper.toDomain(entity) : null;
  }

  async lier(
    utilisateur: Utilisateur,
    fournisseur: Fournisseur,
    idFournisseur: string,
    emailFournisseur: string,
  ): Promise<CompteLie> {
    const entity = this.repository.create({
      utilisateurId: utilisateur.id,
      fournisseur,
      idFournisseur,
      emailFournisseur,
    });
    const saved = await this.repository.save(entity);

    return CompteLieMapper.toDomain(saved);
  }
}
