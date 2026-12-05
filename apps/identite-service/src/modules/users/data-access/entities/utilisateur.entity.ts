import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  type Langue,
  type Role,
  ROLES,
  type StatutCompte,
  STATUTS,
} from '../../business/utilisateur';

/**
 * Compte utilisateur. L'identifiant de connexion est l'e-mail (normalisé en minuscules) ou le
 * téléphone (E.164) ; les deux sont uniques lorsqu'ils sont renseignés (index partiels).
 */
@Entity({ name: 'utilisateur' })
@Check(
  'ck_utilisateur_identifiant',
  '"email" IS NOT NULL OR "telephone" IS NOT NULL',
)
@Index('uq_utilisateur_email', ['email'], {
  unique: true,
  where: 'email IS NOT NULL',
})
@Index('uq_utilisateur_telephone', ['telephone'], {
  unique: true,
  where: 'telephone IS NOT NULL',
})
export class Utilisateur {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 60 })
  nom: string;

  @Column({ type: 'varchar', length: 60 })
  prenom: string;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  telephone: string | null;

  @Column({ name: 'email_verifie', type: 'boolean', default: false })
  emailVerifie: boolean;

  @Column({ name: 'telephone_verifie', type: 'boolean', default: false })
  telephoneVerifie: boolean;

  /** Nul pour un compte créé avec Google, ou après une liaison qui protège du pré-piratage. */
  @Column({ name: 'mot_de_passe_hash', type: 'text', nullable: true })
  motDePasseHash: string | null;

  @Column({
    type: 'enum',
    enum: ROLES,
    enumName: 'role_utilisateur',
    default: 'CONDUCTEUR',
  })
  role: Role;

  @Index('ix_utilisateur_statut')
  @Column({
    type: 'enum',
    enum: STATUTS,
    enumName: 'statut_compte',
    default: 'EN_ATTENTE',
  })
  statut: StatutCompte;

  @Column({ type: 'varchar', length: 2, default: 'fr' })
  langue: Langue;

  @Column({
    name: 'conditions_acceptees_le',
    type: 'timestamptz',
    nullable: true,
  })
  conditionsAccepteesLe: Date | null;

  @Column({
    name: 'consentement_localisation',
    type: 'boolean',
    default: false,
  })
  consentementLocalisation: boolean;

  @Column({
    name: 'consentement_localisation_le',
    type: 'timestamptz',
    nullable: true,
  })
  consentementLocalisationLe: Date | null;

  @Column({ name: 'derniere_connexion', type: 'timestamptz', nullable: true })
  derniereConnexion: Date | null;

  @CreateDateColumn({ name: 'cree_le', type: 'timestamptz' })
  creeLe: Date;

  @UpdateDateColumn({ name: 'modifie_le', type: 'timestamptz' })
  modifieLe: Date;
}
