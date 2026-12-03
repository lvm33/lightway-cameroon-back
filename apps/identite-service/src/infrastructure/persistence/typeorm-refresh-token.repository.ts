import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { RefreshToken } from '../../domain/models/refresh-token';
import {
  RefreshTokenRepository,
  RotationRefreshToken,
} from '../../domain/repositories/refresh-token.repository';
import { RefreshTokenMapper } from './mappers/refresh-token.mapper';

@Injectable()
export class TypeOrmRefreshTokenRepository implements RefreshTokenRepository {
  constructor(
    @InjectRepository(RefreshTokenEntity)
    private readonly repository: Repository<RefreshTokenEntity>,
  ) {}

  async trouverParHash(hash: string): Promise<RefreshToken | null> {
    const entity = await this.repository.findOne({ where: { hash } });

    return entity ? RefreshTokenMapper.toDomain(entity) : null;
  }

  async enregistrer(refreshToken: RefreshToken): Promise<void> {
    await this.repository.save(RefreshTokenMapper.toEntity(refreshToken));
  }

  async rotater(
    hash: string,
    maintenant: Date,
    creerSuivant: (courant: RefreshToken) => RefreshToken,
  ): Promise<RotationRefreshToken> {
    return this.repository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(RefreshTokenEntity);
      const entity = await repository
        .createQueryBuilder('refresh_token')
        .setLock('pessimistic_write')
        .where('refresh_token.hash = :hash', { hash })
        .getOne();

      if (!entity) {
        return { status: 'not-found' };
      }

      const current = RefreshTokenMapper.toDomain(entity);
      if (current.utilise) {
        await repository.update(
          { familleId: current.familleId, revoqueLe: IsNull() },
          { revoqueLe: maintenant },
        );
        return { status: 'reused' };
      }
      if (current.revoqueLe) {
        return { status: 'revoked' };
      }
      if (current.expireLe <= maintenant) {
        return { status: 'expired' };
      }

      const next = creerSuivant(current);
      if (
        next.utilisateurId !== current.utilisateurId ||
        next.familleId !== current.familleId
      ) {
        throw new Error(
          'Refresh token rotation must preserve its owner and family',
        );
      }

      await repository.update({ id: current.id }, { utilise: true });
      await repository.save(RefreshTokenMapper.toEntity(next));
      return {
        status: 'rotated',
        refreshToken: next,
      };
    });
  }

  async revoquerFamille(familleId: string): Promise<void> {
    await this.repository.update(
      { familleId, revoqueLe: IsNull() },
      { revoqueLe: new Date() },
    );
  }

  async revoquerUtilisateur(utilisateurId: string): Promise<void> {
    await this.repository.update(
      { utilisateurId, revoqueLe: IsNull() },
      { revoqueLe: new Date() },
    );
  }
}
