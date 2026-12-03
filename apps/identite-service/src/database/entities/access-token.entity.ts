import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'access_tokens' })
@Index('access_tokens_family_id_idx', ['familyId'])
export class AccessTokenEntity {
  @PrimaryColumn({ type: 'uuid' })
  jti!: string;

  @Column({ name: 'family_id', type: 'uuid' })
  familyId!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;
}
