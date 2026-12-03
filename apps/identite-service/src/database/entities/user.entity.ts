import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

export type UserRole = 'CONDUCTEUR' | 'ADMINISTRATEUR' | 'SUPER_ADMINISTRATEUR';
export type UserStatus = 'EN_ATTENTE' | 'ACTIF' | 'SUSPENDU';
export type UserChannel = 'EMAIL' | 'SMS';

@Entity({ name: 'users' })
@Index('users_identifiant_unique', ['identifiant'], { unique: true })
export class UserEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 60 })
  nom!: string;

  @Column({ type: 'varchar', length: 60 })
  prenom!: string;

  @Column({ type: 'varchar', length: 254 })
  identifiant!: string;

  @Column({ name: 'empreinte_mot_de_passe', type: 'text' })
  empreinteMotDePasse!: string;

  @Column({ type: 'varchar', length: 5 })
  canal!: UserChannel;

  @Column({ type: 'varchar', length: 32 })
  role!: UserRole;

  @Column({ type: 'varchar', length: 16 })
  statut!: UserStatus;

  @Column({ name: 'email_verifie', type: 'boolean', default: false })
  emailVerifie!: boolean;

  @Column({
    name: 'consentement_localisation',
    type: 'boolean',
    default: false,
  })
  consentementLocalisation!: boolean;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;
}
