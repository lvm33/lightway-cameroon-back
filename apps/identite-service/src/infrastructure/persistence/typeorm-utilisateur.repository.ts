import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UtilisateurEntity } from '../../database/entities/utilisateur.entity';
import {
  NouvelUtilisateur,
  Utilisateur,
} from '../../domain/models/utilisateur';
import { UtilisateurRepository } from '../../domain/repositories/utilisateur.repository';
import { UtilisateurMapper } from './mappers/utilisateur.mapper';

@Injectable()
export class TypeOrmUtilisateurRepository implements UtilisateurRepository {
  constructor(
    @InjectRepository(UtilisateurEntity)
    private readonly repository: Repository<UtilisateurEntity>,
  ) {}

  async trouverParIdentifiant(
    identifiant: string,
  ): Promise<Utilisateur | null> {
    const entity = await this.repository.findOne({
      where: [{ email: identifiant }, { telephone: identifiant }],
    });

    return entity ? UtilisateurMapper.toDomain(entity) : null;
  }

  async trouverParId(id: string): Promise<Utilisateur | null> {
    const entity = await this.repository.findOneBy({ id });
    return entity ? UtilisateurMapper.toDomain(entity) : null;
  }

  async creer(utilisateur: NouvelUtilisateur): Promise<Utilisateur> {
    const entity = this.repository.create(
      UtilisateurMapper.toEntity(utilisateur),
    );
    const saved = await this.repository.save(entity);

    return UtilisateurMapper.toDomain(saved);
  }

  async mettreAJour(utilisateur: Utilisateur): Promise<void> {
    const result = await this.repository.update(
      { id: utilisateur.id },
      UtilisateurMapper.toUpdateEntity(utilisateur),
    );

    if (result.affected === 0) {
      throw new Error('Impossible de mettre à jour un utilisateur inexistant');
    }
  }
}
