import { ConflictException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { UserEntity } from '../../database/entities/user.entity';
import { UsersRepository } from './users.repository';

describe('UsersRepository', () => {
  const repository = {
    findOneBy: jest.fn(),
    save: jest.fn(),
  };
  let users: UsersRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    users = new UsersRepository(
      repository as unknown as Repository<UserEntity>,
    );
  });

  it('recherche un compte par identifiant normalisé', async () => {
    repository.findOneBy.mockResolvedValue(null);

    await expect(
      users.chercherParIdentifiant('jean@example.com'),
    ).resolves.toBeNull();
    expect(repository.findOneBy).toHaveBeenCalledWith({
      identifiant: 'jean@example.com',
    });
  });

  it('convertit la contrainte unique PostgreSQL en conflit fonctionnel', async () => {
    repository.save.mockRejectedValue({
      driverError: {
        code: '23505',
        constraint: 'users_identifiant_unique',
      },
    });

    await expect(users.enregistrer(new UserEntity())).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
