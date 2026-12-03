import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Fournisseur } from '../../domain/models/auth-enums';
import { UtilisateurEntity } from './utilisateur.entity';

@Entity({ name: 'compte_lie' })
@Index('UQ_compte_lie_fournisseur_id', ['fournisseur', 'idFournisseur'], {
  unique: true,
})
@Index('IDX_compte_lie_utilisateur_id', ['utilisateurId'])
export class CompteLieEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'utilisateur_id', type: 'uuid' })
  utilisateurId!: string;

  @ManyToOne(() => UtilisateurEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur!: UtilisateurEntity;

  @Column({
    type: 'enum',
    enum: Fournisseur,
    enumName: 'fournisseur_identite_enum',
  })
  fournisseur!: Fournisseur;

  @Column({ name: 'id_fournisseur', type: 'varchar', length: 255 })
  idFournisseur!: string;

  @Column({ name: 'email_fournisseur', type: 'varchar', length: 254 })
  emailFournisseur!: string;

  @Column({ name: 'date_liaison', type: 'timestamptz', default: () => 'now()' })
  dateLiaison!: Date;
}
