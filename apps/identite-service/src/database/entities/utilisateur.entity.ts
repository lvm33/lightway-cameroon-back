import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { Role, StatutCompte } from '../../domain/models/auth-enums';

@Entity({ name: 'utilisateur' })
@Index('UQ_utilisateur_email', ['email'], {
  unique: true,
  where: '"email" IS NOT NULL',
})
@Index('UQ_utilisateur_telephone', ['telephone'], {
  unique: true,
  where: '"telephone" IS NOT NULL',
})
@Index('IDX_utilisateur_statut', ['statut'])
export class UtilisateurEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 60 })
  nom!: string;

  @Column({ type: 'varchar', length: 60 })
  prenom!: string;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email!: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  telephone!: string | null;

  @Column({
    name: 'mot_de_passe_hash',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  motDePasseHash!: string | null;

  @Column({ name: 'email_verifie', type: 'boolean', default: false })
  emailVerifie!: boolean;

  @Column({ name: 'telephone_verifie', type: 'boolean', default: false })
  telephoneVerifie!: boolean;

  @Column({
    type: 'enum',
    enum: Role,
    enumName: 'role_utilisateur_enum',
    default: Role.CONDUCTEUR,
  })
  role!: Role;

  @Column({
    type: 'enum',
    enum: StatutCompte,
    enumName: 'statut_compte_enum',
    default: StatutCompte.EN_ATTENTE,
  })
  statut!: StatutCompte;

  @Column({ type: 'varchar', length: 10, default: 'fr' })
  langue!: string;

  @Column({
    name: 'date_creation',
    type: 'timestamptz',
    default: () => 'now()',
  })
  dateCreation!: Date;

  @Column({ name: 'derniere_connexion', type: 'timestamptz', nullable: true })
  derniereConnexion!: Date | null;
}
