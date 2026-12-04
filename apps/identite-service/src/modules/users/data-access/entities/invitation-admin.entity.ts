import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Invitation d'un administrateur : seule l'empreinte du jeton est conservée. */
@Entity({ name: 'invitation_admin' })
@Index('uq_invitation_admin_empreinte', ['empreinte'], { unique: true })
@Index('ix_invitation_admin_utilisateur', ['utilisateurId'])
export class InvitationAdmin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'utilisateur_id', type: 'uuid' })
  utilisateurId: string;

  @Column({ type: 'char', length: 64 })
  empreinte: string;

  @Column({ name: 'expire_le', type: 'timestamptz' })
  expireLe: Date;

  @Column({ name: 'utilisee_le', type: 'timestamptz', nullable: true })
  utiliseeLe: Date | null;

  @Column({ name: 'cree_par', type: 'uuid', nullable: true })
  creePar: string | null;

  @CreateDateColumn({ name: 'cree_le', type: 'timestamptz' })
  creeLe: Date;
}
