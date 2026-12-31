import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  InvitationRepository,
  NouvelleInvitation,
} from '../../business/invitation.repository';
import { InvitationAdmin } from '../entities/invitation-admin.entity';

@Injectable()
export class TypeOrmInvitationRepository implements InvitationRepository {
  constructor(
    @InjectRepository(InvitationAdmin)
    private readonly repo: Repository<InvitationAdmin>,
  ) {}

  async remplacer(invitation: NouvelleInvitation): Promise<void> {
    await this.repo.manager.transaction(async (m) => {
      await m.delete(InvitationAdmin, {
        utilisateurId: invitation.utilisateurId,
      });
      await m.insert(InvitationAdmin, invitation);
    });
  }

  async consommer(empreinte: string, maintenant: Date): Promise<string | null> {
    const resultat = await this.repo
      .createQueryBuilder()
      .update(InvitationAdmin)
      .set({ utiliseeLe: maintenant })
      .where('empreinte = :empreinte', { empreinte })
      .andWhere('utilisee_le IS NULL')
      .andWhere('expire_le > :maintenant', { maintenant })
      .returning(['utilisateurId'])
      .execute();
    const ligne = (resultat.raw as { utilisateur_id?: string }[])[0];
    return ligne?.utilisateur_id ?? null;
  }

  async annuler(utilisateurId: string): Promise<void> {
    await this.repo.delete({ utilisateurId });
  }
}
