import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { JournalSecurite } from './journal-securite.entity';
import type {
  EntreeJournal,
  JournalSecuriteRepository,
} from './journal-securite.repository';

@Injectable()
export class TypeOrmJournalSecuriteRepository implements JournalSecuriteRepository {
  constructor(
    @InjectRepository(JournalSecurite)
    private readonly repo: Repository<JournalSecurite>,
  ) {}

  async ajouter(entree: EntreeJournal): Promise<void> {
    await this.repo.insert({
      // Le type de colonne jsonb n'est pas représentable par QueryDeepPartialEntity.
      details: (entree.details ?? null) as never,
      evenement: entree.evenement,
      utilisateurId: entree.utilisateurId ?? null,
      identifiantMasque: entree.identifiantMasque ?? null,
      ip: entree.ip ?? null,
    });
  }
}
