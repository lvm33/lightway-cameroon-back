import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { UserEntity } from '../../database/entities/user.entity';

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repository: Repository<UserEntity>,
  ) {}

  chercherParIdentifiant(identifiant: string): Promise<UserEntity | null> {
    return this.repository.findOneBy({ identifiant });
  }

  chercherParId(id: string): Promise<UserEntity | null> {
    return this.repository.findOneBy({ id });
  }

  async enregistrer(utilisateur: UserEntity): Promise<UserEntity> {
    try {
      return await this.repository.save(utilisateur);
    } catch (erreur) {
      if (this.estConflitIdentifiant(erreur)) {
        throw new ConflictException({
          code: 'IDENTIFIANT_EXISTANT',
          message: 'Cet identifiant est déjà utilisé.',
        });
      }

      throw erreur;
    }
  }

  private estConflitIdentifiant(
    erreur: unknown,
  ): erreur is { driverError: { code: string; constraint?: string } } {
    if (
      typeof erreur !== 'object' ||
      erreur === null ||
      !('driverError' in erreur)
    ) {
      return false;
    }

    const driverError = erreur.driverError;

    return (
      typeof driverError === 'object' &&
      driverError !== null &&
      'code' in driverError &&
      driverError.code === '23505' &&
      'constraint' in driverError &&
      driverError.constraint === 'users_identifiant_unique'
    );
  }
}
