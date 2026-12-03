import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import {
  ResultatSecurite,
  TypeEvenementSecurite,
} from '../../domain/models/auth-enums';
import { UtilisateurEntity } from './utilisateur.entity';

@Entity({ name: 'journal_securite' })
@Index('IDX_journal_securite_utilisateur_date', ['utilisateurId', 'dateHeure'])
export class JournalSecuriteEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    type: 'enum',
    enum: TypeEvenementSecurite,
    enumName: 'type_evenement_securite_enum',
  })
  type!: TypeEvenementSecurite;

  @Column({ name: 'utilisateur_id', type: 'uuid', nullable: true })
  utilisateurId!: string | null;

  @ManyToOne(() => UtilisateurEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur!: UtilisateurEntity | null;

  @Column({
    name: 'identifiant_saisi',
    type: 'varchar',
    length: 254,
    nullable: true,
  })
  identifiantSaisi!: string | null;

  @Column({ name: 'adresse_ip', type: 'varchar', length: 45 })
  adresseIp!: string;

  @Column({ name: 'agent_utilisateur', type: 'varchar', length: 512 })
  agentUtilisateur!: string;

  @Column({
    type: 'enum',
    enum: ResultatSecurite,
    enumName: 'resultat_securite_enum',
  })
  resultat!: ResultatSecurite;

  @Column({ name: 'date_heure', type: 'timestamptz', default: () => 'now()' })
  dateHeure!: Date;
}
