import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { type Fournisseur, FOURNISSEURS } from '../../business/utilisateur';
import { Utilisateur } from './utilisateur.entity';

/** Compte d'un fournisseur d'identité (Google) lié à un utilisateur. */
@Entity({ name: 'compte_lie' })
@Index('uq_compte_lie_fournisseur', ['fournisseur', 'idFournisseur'], {
  unique: true,
})
export class CompteLie {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('ix_compte_lie_utilisateur')
  @Column({ name: 'utilisateur_id', type: 'uuid' })
  utilisateurId: string;

  @ManyToOne(() => Utilisateur, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'utilisateur_id',
    foreignKeyConstraintName: 'fk_compte_lie_utilisateur',
  })
  utilisateur?: Utilisateur;

  @Column({
    type: 'enum',
    enum: FOURNISSEURS,
    enumName: 'fournisseur_identite',
  })
  fournisseur: Fournisseur;

  /** Identifiant stable chez le fournisseur (claim « sub » de Google). */
  @Column({ name: 'id_fournisseur', type: 'varchar', length: 255 })
  idFournisseur: string;

  @Column({ type: 'varchar', length: 254, nullable: true })
  email: string | null;

  @CreateDateColumn({ name: 'cree_le', type: 'timestamptz' })
  creeLe: Date;
}
