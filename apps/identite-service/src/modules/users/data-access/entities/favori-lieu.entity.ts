import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'favori_lieu' })
@Index('uq_favori_lieu_utilisateur_lieu', ['utilisateurId', 'placeId'], {
  unique: true,
})
@Check('ck_favori_lieu_latitude', '"latitude" >= -90 AND "latitude" <= 90')
@Check('ck_favori_lieu_longitude', '"longitude" >= -180 AND "longitude" <= 180')
export class FavoriLieu {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'utilisateur_id', type: 'uuid' })
  utilisateurId: string;

  @Column({ name: 'lieu_id', type: 'varchar', length: 255 })
  placeId: string;

  @Column({ name: 'nom_personnalise', type: 'varchar', length: 60 })
  customName: string;

  @Column({ name: 'nom_lieu', type: 'varchar', length: 250 })
  name: string;

  @Column({ name: 'adresse', type: 'varchar', length: 500 })
  address: string;

  @Column({ type: 'double precision' })
  latitude: number;

  @Column({ type: 'double precision' })
  longitude: number;

  @Column({ name: 'categorie', type: 'varchar', length: 100, nullable: true })
  category: string | null;

  @CreateDateColumn({ name: 'cree_le', type: 'timestamptz' })
  creeLe: Date;

  @UpdateDateColumn({ name: 'modifie_le', type: 'timestamptz' })
  modifieLe: Date;
}
