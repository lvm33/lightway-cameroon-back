import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, Repository } from 'typeorm';
import type {
  NouveauRefreshToken,
  RefreshTokenRepository,
} from '../business/refresh-token.repository';
import { RefreshToken } from './refresh-token.entity';

@Injectable()
export class TypeOrmRefreshTokenRepository implements RefreshTokenRepository {
  constructor(
    @InjectRepository(RefreshToken)
    private readonly repo: Repository<RefreshToken>,
  ) {}

  creer(donnees: NouveauRefreshToken): Promise<RefreshToken> {
    return this.repo.save(this.repo.create(donnees));
  }

  trouverParHash(hash: string): Promise<RefreshToken | null> {
    return this.repo.findOneBy({ hash });
  }

  async consommer(
    hash: string,
    maintenant: Date,
  ): Promise<RefreshToken | null> {
    const resultat = await this.repo
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ utilise: true })
      .where(
        'hash = :hash AND utilise = false AND revoque_le IS NULL AND expire_le > :maintenant',
        { hash, maintenant },
      )
      .returning('*')
      .execute();
    const lignes = resultat.raw as Record<string, unknown>[];
    if (lignes.length === 0) return null;
    return this.repo.create({
      id: lignes[0].id as string,
      hash,
      utilisateurId: lignes[0].utilisateur_id as string,
      familleId: lignes[0].famille_id as string,
      appareil: lignes[0].appareil as string,
      expireLe: new Date(lignes[0].expire_le as string),
      utilise: true,
      revoqueLe: null,
    });
  }

  async revoquerFamille(familleId: string, maintenant: Date): Promise<void> {
    await this.repo.update(
      { familleId, revoqueLe: IsNull() },
      { revoqueLe: maintenant },
    );
  }

  async revoquerTous(utilisateurId: string, maintenant: Date): Promise<void> {
    await this.repo.update(
      { utilisateurId, revoqueLe: IsNull() },
      { revoqueLe: maintenant },
    );
  }

  async supprimerExpires(avant: Date): Promise<number> {
    const resultat = await this.repo.delete({ expireLe: LessThan(avant) });
    return resultat.affected ?? 0;
  }
}
