import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { adresseIp, type RequeteLightway } from '../../../shared/http/requete';
import { Public } from '../../security/rbac/public.decorator';
import { InvitationService } from '../business/invitation.service';
import { AcceptationInvitationDto } from './dto/comptes.dto';

/** Activation d'un compte administrateur depuis le lien reçu par e-mail. */
@Public()
@Controller('api/v1/auth/invitation')
export class InvitationController {
  constructor(private readonly invitations: InvitationService) {}

  @Post('accept')
  @HttpCode(204)
  async accepter(
    @Body() dto: AcceptationInvitationDto,
    @Req() req: RequeteLightway,
  ): Promise<void> {
    await this.invitations.accepter(dto.jeton, dto.motDePasse, adresseIp(req));
  }
}
