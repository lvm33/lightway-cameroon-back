import { RefreshToken } from '../../../domain/models/refresh-token';
import { RefreshTokenEntity } from '../../../database/entities/refresh-token.entity';

export class RefreshTokenMapper {
  static toDomain(entity: RefreshTokenEntity): RefreshToken {
    return {
      id: entity.id,
      utilisateurId: entity.utilisateurId,
      hash: entity.hash,
      familleId: entity.familleId,
      appareil: entity.appareil,
      adresseIp: entity.adresseIp,
      creeLe: entity.creeLe,
      expireLe: entity.expireLe,
      utilise: entity.utilise,
      revoqueLe: entity.revoqueLe,
    };
  }

  static toEntity(refreshToken: RefreshToken): Partial<RefreshTokenEntity> {
    return { ...refreshToken };
  }
}
