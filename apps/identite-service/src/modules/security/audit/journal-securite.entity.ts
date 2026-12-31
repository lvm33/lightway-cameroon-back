import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export const EVENEMENTS_SECURITE = [
  'INSCRIPTION',
  'COMPTE_VERIFIE',
  'CONNEXION_REUSSIE',
  'CONNEXION_ECHEC',
  'SECOND_FACTEUR_ENVOYE',
  'CONNEXION_GOOGLE',
  'COMPTE_GOOGLE_LIE',
  'REUTILISATION_JETON',
  'DECONNEXION',
  'REINITIALISATION_DEMANDEE',
  'MOT_DE_PASSE_REINITIALISE',
  'VERROUILLAGE',
  'COMPTE_ADMIN_CREE',
  'INVITATION_ENVOYEE',
  'COMPTE_ACTIVE',
  'COMPTE_MODIFIE',
  'COMPTE_SUSPENDU',
  'COMPTE_REACTIVE',
  'COMPTE_SUPPRIME',
  'SECOND_FACTEUR_ECHEC',
] as const;

/** Événements ajoutés par la migration GestionComptes1764900000000. */
export const EVENEMENTS_GESTION_COMPTES = EVENEMENTS_SECURITE.slice(
  EVENEMENTS_SECURITE.indexOf('COMPTE_ADMIN_CREE'),
  EVENEMENTS_SECURITE.indexOf('SECOND_FACTEUR_ECHEC'),
);
export type EvenementSecurite = (typeof EVENEMENTS_SECURITE)[number];

/**
 * Journal des événements de sécurité, en ajout seul : un déclencheur PostgreSQL refuse toute
 * modification ou suppression. Aucun mot de passe, code ni jeton n'y est écrit ; les
 * identifiants sont masqués.
 */
@Entity({ name: 'journal_securite' })
@Index('ix_journal_securite_utilisateur_date', ['utilisateurId', 'dateHeure'])
export class JournalSecurite {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    generatedIdentity: 'ALWAYS',
  })
  id: string;

  @Column({ name: 'utilisateur_id', type: 'uuid', nullable: true })
  utilisateurId: string | null;

  @Column({
    type: 'enum',
    enum: EVENEMENTS_SECURITE,
    enumName: 'evenement_securite',
  })
  evenement: EvenementSecurite;

  @Column({
    name: 'identifiant_masque',
    type: 'varchar',
    length: 254,
    nullable: true,
  })
  identifiantMasque: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;

  @Column({ name: 'date_heure', type: 'timestamptz', default: () => 'now()' })
  dateHeure: Date;
}
