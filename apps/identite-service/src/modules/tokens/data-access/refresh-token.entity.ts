import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Utilisateur } from '../../users/data-access/entities/utilisateur.entity';

/**
 * Jeton de rafraîchissement : seule son empreinte SHA-256 est stockée. Les jetons d'une même
 * session forment une famille ; la réutilisation d'un jeton consommé révoque la famille.
 */
@Entity({ name: 'refresh_token' })
export class RefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('uq_refresh_token_hash', { unique: true })
  @Column({ type: 'char', length: 64 })
  hash: string;

  @Index('ix_refresh_token_utilisateur')
  @Column({ name: 'utilisateur_id', type: 'uuid' })
  utilisateurId: string;

  @ManyToOne(() => Utilisateur, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'utilisateur_id',
    foreignKeyConstraintName: 'fk_refresh_token_utilisateur',
  })
  utilisateur?: Utilisateur;

  @Index('ix_refresh_token_famille')
  @Column({ name: 'famille_id', type: 'uuid' })
  familleId: string;

  @Column({ type: 'varchar', length: 128 })
  appareil: string;

  @Column({ name: 'expire_le', type: 'timestamptz' })
  expireLe: Date;

  @Column({ type: 'boolean', default: false })
  utilise: boolean;

  @Column({ name: 'revoque_le', type: 'timestamptz', nullable: true })
  revoqueLe: Date | null;

  @CreateDateColumn({ name: 'cree_le', type: 'timestamptz' })
  creeLe: Date;
}
