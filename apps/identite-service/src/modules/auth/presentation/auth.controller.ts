import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../../../core/config/app-config';
import {
  adresseIp,
  lireCookie,
  NOM_COOKIE_REFRESH,
  type RequeteLightway,
} from '../../../shared/http/requete';
import { Public } from '../../security/rbac/public.decorator';
import { DUREE_JETON_RAFRAICHISSEMENT_MS } from '../../tokens/business/token.service';
import { AuthService, type Connecte } from '../business/auth.service';
import {
  ConnexionDto,
  DeconnexionDto,
  GoogleDto,
  IdentifiantDto,
  InscriptionDto,
  RafraichirDto,
  ReinitialisationDto,
  VerificationDto,
} from './dto/auth.dto';

export interface JetonsDto {
  accessToken: string;
  refreshToken?: string;
  tokenType: 'Bearer';
  expiresIn: number;
  utilisateur: {
    id: string;
    nom: string;
    prenom: string;
    role: string;
    emailVerifie: boolean;
  };
}

const COOKIE_REFRESH: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api/v1/auth',
};

/**
 * Routes d'authentification (contrat docs/api/openapi.yaml). Toutes sont publiques : elles
 * ouvrent la session. Le client web (origine listée dans WEB_CLIENT_ORIGINS) reçoit le jeton
 * de rafraîchissement dans un cookie HttpOnly au lieu du corps de la réponse.
 */
@Public()
@Controller('api/v1/auth')
export class AuthController {
  private readonly originesWeb: Set<string>;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<AppConfig, true>,
  ) {
    this.originesWeb = new Set(config.getOrThrow<string[]>('webOrigins'));
  }

  @Post('register')
  @HttpCode(201)
  inscrire(@Body() dto: InscriptionDto, @Req() req: RequeteLightway) {
    return this.auth.inscrire(dto, adresseIp(req));
  }

  @Post('verify')
  @HttpCode(200)
  async verifier(
    @Body() dto: VerificationDto,
    @Req() req: RequeteLightway,
    @Res({ passthrough: true }) res: Response,
  ): Promise<JetonsDto> {
    return this.repondre(
      req,
      res,
      await this.auth.verifierCompte(dto, adresseIp(req)),
    );
  }

  @Post('verify/resend')
  @HttpCode(202)
  async renvoyer(@Body() dto: IdentifiantDto): Promise<void> {
    await this.auth.renvoyerCode(dto.identifiant);
  }

  @Post('login')
  @HttpCode(200)
  async connecter(
    @Body() dto: ConnexionDto,
    @Req() req: RequeteLightway,
    @Res({ passthrough: true }) res: Response,
  ): Promise<JetonsDto | { secondFacteurRequis: true; canal: 'EMAIL' }> {
    const resultat = await this.auth.connecter(dto, adresseIp(req));
    if (resultat.type === 'second-facteur')
      return { secondFacteurRequis: true, canal: resultat.canal };
    return this.repondre(req, res, resultat);
  }

  @Post('login/second-factor')
  @HttpCode(200)
  async secondFacteur(
    @Body() dto: VerificationDto,
    @Req() req: RequeteLightway,
    @Res({ passthrough: true }) res: Response,
  ): Promise<JetonsDto> {
    return this.repondre(
      req,
      res,
      await this.auth.validerSecondFacteur(dto, adresseIp(req)),
    );
  }

  @Post('google')
  async google(
    @Body() dto: GoogleDto,
    @Req() req: RequeteLightway,
    @Res({ passthrough: true }) res: Response,
  ): Promise<JetonsDto | { secondFacteurRequis: true; canal: 'EMAIL' }> {
    const resultat = await this.auth.connecterAvecGoogle(dto, adresseIp(req));
    if (resultat.type === 'second-facteur') {
      res.status(200);
      return { secondFacteurRequis: true, canal: resultat.canal };
    }
    res.status(resultat.cree ? 201 : 200);
    return this.repondre(req, res, resultat);
  }

  @Post('refresh')
  @HttpCode(200)
  async rafraichir(
    @Body() dto: RafraichirDto,
    @Req() req: RequeteLightway,
    @Res({ passthrough: true }) res: Response,
  ): Promise<JetonsDto> {
    const brut = dto.refreshToken ?? lireCookie(req, NOM_COOKIE_REFRESH);
    return this.repondre(
      req,
      res,
      await this.auth.rafraichir(brut, adresseIp(req)),
    );
  }

  @Post('logout')
  @HttpCode(204)
  async deconnecter(
    @Body() dto: DeconnexionDto,
    @Req() req: RequeteLightway,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const brut = dto.refreshToken ?? lireCookie(req, NOM_COOKIE_REFRESH);
    await this.auth.deconnecter(brut, dto.partout ?? false, adresseIp(req));
    if (this.estClientWeb(req))
      res.clearCookie(NOM_COOKIE_REFRESH, COOKIE_REFRESH);
  }

  @Post('password/forgot')
  @HttpCode(202)
  async oublie(
    @Body() dto: IdentifiantDto,
    @Req() req: RequeteLightway,
  ): Promise<void> {
    await this.auth.demanderReinitialisation(dto.identifiant, adresseIp(req));
  }

  @Post('password/reset')
  @HttpCode(204)
  async reinitialiser(
    @Body() dto: ReinitialisationDto,
    @Req() req: RequeteLightway,
  ): Promise<void> {
    await this.auth.reinitialiserMotDePasse(dto, adresseIp(req));
  }

  private estClientWeb(req: RequeteLightway): boolean {
    const origine = req.headers.origin;
    return typeof origine === 'string' && this.originesWeb.has(origine);
  }

  private repondre(
    req: RequeteLightway,
    res: Response,
    { jetons, utilisateur }: Connecte,
  ): JetonsDto {
    const corps: JetonsDto = {
      accessToken: jetons.accessToken,
      tokenType: 'Bearer',
      expiresIn: jetons.expiresIn,
      utilisateur: {
        id: utilisateur.id,
        nom: utilisateur.nom,
        prenom: utilisateur.prenom,
        role: utilisateur.role,
        emailVerifie: utilisateur.emailVerifie,
      },
    };
    if (this.estClientWeb(req)) {
      res.cookie(NOM_COOKIE_REFRESH, jetons.refreshToken, {
        ...COOKIE_REFRESH,
        maxAge: DUREE_JETON_RAFRAICHISSEMENT_MS,
      });
    } else {
      corps.refreshToken = jetons.refreshToken;
    }
    res.setHeader('Cache-Control', 'no-store');
    return corps;
  }
}
