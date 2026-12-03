import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JournalSecuriteEntity } from '../database/entities/journal-securite.entity';
import {
  ResultatSecurite,
  TypeEvenementSecurite,
} from '../domain/models/auth-enums';
import { JournalSecuriteService } from './journal-securite.service';

describe('JournalSecuriteService', () => {
  it('only inserts allow-listed security event fields', async () => {
    const journal = { insert: jest.fn().mockResolvedValue(undefined) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        JournalSecuriteService,
        {
          provide: getRepositoryToken(JournalSecuriteEntity),
          useValue: journal,
        },
      ],
    }).compile();
    const service = moduleRef.get(JournalSecuriteService);

    await service.enregistrer({
      type: TypeEvenementSecurite.CONNEXION_ECHEC,
      utilisateurId: null,
      identifiantSaisi: 'aline@example.test',
      adresseIp: '192.0.2.10',
      agentUtilisateur: 'test-agent',
      resultat: ResultatSecurite.ECHEC,
    });

    expect(journal.insert).toHaveBeenCalledWith({
      type: TypeEvenementSecurite.CONNEXION_ECHEC,
      utilisateurId: null,
      identifiantSaisi: 'aline@example.test',
      adresseIp: '192.0.2.10',
      agentUtilisateur: 'test-agent',
      resultat: ResultatSecurite.ECHEC,
    });
    expect(Object.keys(journal.insert.mock.calls[0][0])).not.toEqual(
      expect.arrayContaining(['motDePasse', 'code', 'jeton']),
    );
  });
});
