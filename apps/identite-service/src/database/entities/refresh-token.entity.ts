import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UtilisateurEntity } from './utilisateur.entity';

@Entity({ name: 'refresh_token' })
@Index('UQ_refresh_token_hash', ['hash'], { unique: true })
@Index('IDX_refresh_token_famille_id', ['familleId'])
@Index('IDX_refresh_token_utilisateur_id', ['utilisateurId'])
export class RefreshTokenEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'utilisateur_id', type: 'uuid' })
  utilisateurId!: string;

  @ManyToOne(() => UtilisateurEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur!: UtilisateurEntity;

  @Column({ type: 'varchar', length: 64 })
  hash!: string;

  @Column({ name: 'famille_id', type: 'uuid' })
  familleId!: string;

  @Column({ type: 'varchar', length: 128 })
  appareil!: string;

  @Column({ name: 'adresse_ip', type: 'varchar', length: 45 })
  adresseIp!: string;

  @Column({ name: 'cree_le', type: 'timestamptz', default: () => 'now()' })
  creeLe!: Date;

  @Column({ name: 'expire_le', type: 'timestamptz' })
  expireLe!: Date;

  @Column({ type: 'boolean', default: false })
  utilise!: boolean;

  @Column({ name: 'revoque_le', type: 'timestamptz', nullable: true })
  revoqueLe!: Date | null;
}
