import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JournalSecuriteEntity } from '../database/entities/journal-securite.entity';
import {
  ResultatSecurite,
  TypeEvenementSecurite,
} from '../domain/models/auth-enums';

export interface EntreeJournalSecurite {
  type: TypeEvenementSecurite;
  utilisateurId: string | null;
  identifiantSaisi: string | null;
  adresseIp: string;
  agentUtilisateur: string;
  resultat: ResultatSecurite;
}

@Injectable()
export class JournalSecuriteService {
  constructor(
    @InjectRepository(JournalSecuriteEntity)
    private readonly journal: Repository<JournalSecuriteEntity>,
  ) {}

  async enregistrer(entree: Readonly<EntreeJournalSecurite>): Promise<void> {
    await this.journal.insert({
      type: entree.type,
      utilisateurId: entree.utilisateurId,
      identifiantSaisi: entree.identifiantSaisi,
      adresseIp: entree.adresseIp,
      agentUtilisateur: entree.agentUtilisateur,
      resultat: entree.resultat,
    });
  }
}
