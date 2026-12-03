import {
  ArgumentsHost,
  Body,
  Catch,
  Controller,
  ExceptionFilter,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { AuthService } from './application/auth.service';
import { SessionService } from './application/session.service';

const erreursConnexion: Record<string, { type: string; title: string }> = {
  VALIDATION: {
    type: '/erreurs/validation',
    title: 'Données invalides',
  },
  IDENTIFIANTS_INCORRECTS: {
    type: '/erreurs/identifiants-incorrects',
    title: 'Identifiants incorrects',
  },
  COMPTE_NON_VERIFIE: {
    type: '/erreurs/compte-non-verifie',
    title: 'Compte non vérifié',
  },
  COMPTE_SUSPENDU: {
    type: '/erreurs/compte-suspendu',
    title: 'Compte suspendu',
  },
  CODE_INVALIDE: {
    type: '/erreurs/code-invalide',
    title: 'Code invalide',
  },
  CODE_EXPIRE: {
    type: '/erreurs/code-expire',
    title: 'Code expiré',
  },
  TROP_DE_TENTATIVES: {
    type: '/erreurs/trop-de-tentatives',
    title: 'Trop de tentatives',
  },
  SECOND_FACTEUR_INDISPONIBLE: {
    type: '/erreurs/second-facteur-indisponible',
    title: 'Second facteur indisponible',
  },
  MOT_DE_PASSE_FAIBLE: {
    type: '/erreurs/mot-de-passe-faible',
    title: 'Mot de passe trop faible',
  },
  SESSION_EXPIREE: {
    type: '/erreurs/session-expiree',
    title: 'Session expirée',
  },
  JETON_INVALIDE: {
    type: '/erreurs/jeton-invalide',
    title: 'Jeton invalide',
  },
};

@Catch(HttpException)
class LoginProblemDetailsFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();
    const details =
      typeof exceptionResponse === 'string'
        ? {}
        : (exceptionResponse as {
            code?: unknown;
            message?: unknown;
            erreurs?: unknown;
            retryAfterSeconds?: unknown;
          });
    const code = typeof details.code === 'string' ? details.code : 'VALIDATION';
    const erreur = erreursConnexion[code] ?? erreursConnexion.VALIDATION;
    const detail =
      typeof details.message === 'string'
        ? details.message
        : Array.isArray(details.message)
          ? details.message.join(', ')
          : typeof exceptionResponse === 'string'
            ? exceptionResponse
            : exception.message;
    const problem = {
      type: erreur.type,
      title: erreur.title,
      status,
      code,
      detail,
      instance: request.originalUrl.split('?')[0],
      traceId: randomUUID(),
      ...(Array.isArray(details.erreurs) ? { erreurs: details.erreurs } : {}),
    };

    response.status(status);
    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      const retryAfterSeconds = details.retryAfterSeconds;
      response.setHeader(
        'Retry-After',
        typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0
          ? Math.ceil(retryAfterSeconds).toString()
          : '900',
      );
    }

    response.type('application/problem+json').send(problem);
  }
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseFilters(LoginProblemDetailsFilter)
  connecter(
    @Body() dto: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.avecJetonWeb(
      this.authService.connecter(dto, req.ip ?? 'inconnu'),
      req,
      response,
    );
  }

  @Post('login/second-factor')
  @HttpCode(HttpStatus.OK)
  @UseFilters(LoginProblemDetailsFilter)
  validerSecondFacteur(
    @Body() dto: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.avecJetonWeb(
      this.authService.validerSecondFacteur(dto),
      req,
      response,
    );
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  inscrire(@Body() dto: unknown, @Req() req: Request) {
    return this.authService.inscrire(dto, req.ip ?? 'inconnu');
  }

  @Post('verify')
  verifier(@Body() dto: unknown) {
    return this.authService.verifier(dto);
  }

  @Post('verify/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  renvoyerCode(@Body() dto: unknown) {
    return this.authService.renvoyerCode(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseFilters(LoginProblemDetailsFilter)
  rafraichir(
    @Body() dto: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = this.obtenirRefreshToken(dto, req);

    return this.avecJetonWeb(
      this.sessions.rafraichir(refreshToken),
      req,
      response,
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseFilters(LoginProblemDetailsFilter)
  async deconnecter(
    @Body() dto: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const { refreshToken, partout } = this.lireRequeteDeconnexion(dto, req);
    await this.sessions.deconnecter(refreshToken, partout);
    response.clearCookie('refresh_token', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
    });
  }

  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseFilters(LoginProblemDetailsFilter)
  demanderReinitialisation(@Body() dto: unknown): Promise<void> {
    return this.authService.demanderReinitialisation(dto);
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseFilters(LoginProblemDetailsFilter)
  reinitialiserMotDePasse(@Body() dto: unknown): Promise<void> {
    return this.authService.reinitialiserMotDePasse(dto);
  }

  private obtenirRefreshToken(dto: unknown, request: Request): string {
    const corps = dto === undefined ? {} : dto;

    if (!this.estObjet(corps)) {
      throw new HttpException(
        {
          code: 'VALIDATION',
          message: 'Données de session invalides.',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const valeurJeton = corps.refreshToken;
    if (
      Object.keys(corps).some((champ) => champ !== 'refreshToken') ||
      (valeurJeton !== undefined &&
        (typeof valeurJeton !== 'string' ||
          !/^[A-Za-z0-9_-]{43}$/.test(valeurJeton)))
    ) {
      throw new HttpException(
        {
          code: 'VALIDATION',
          message: 'Données de session invalides.',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const cookieToken = this.lireCookie(request, 'refresh_token');
    const bodyToken = typeof valeurJeton === 'string' ? valeurJeton : undefined;
    const refreshToken = request.headers.origin ? cookieToken : bodyToken;

    if (!refreshToken) {
      throw new HttpException(
        {
          code: 'SESSION_EXPIREE',
          message: 'Votre session a expiré. Reconnectez-vous.',
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    return refreshToken ?? '';
  }

  private lireRequeteDeconnexion(
    dto: unknown,
    request: Request,
  ): { refreshToken?: string; partout: boolean } {
    const corps = dto === undefined ? {} : dto;

    if (!this.estObjet(corps)) {
      throw new HttpException(
        {
          code: 'VALIDATION',
          message: 'Données de déconnexion invalides.',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const valeurJeton = corps.refreshToken;
    const partout = corps.partout;
    if (
      Object.keys(corps).some(
        (champ) => !['refreshToken', 'partout'].includes(champ),
      ) ||
      (valeurJeton !== undefined &&
        (typeof valeurJeton !== 'string' ||
          !/^[A-Za-z0-9_-]{43}$/.test(valeurJeton))) ||
      (partout !== undefined && typeof partout !== 'boolean')
    ) {
      throw new HttpException(
        {
          code: 'VALIDATION',
          message: 'Données de déconnexion invalides.',
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    return {
      refreshToken: request.headers.origin
        ? this.lireCookie(request, 'refresh_token')
        : typeof valeurJeton === 'string'
          ? valeurJeton
          : undefined,
      partout: partout === true,
    };
  }

  private lireCookie(request: Request, nom: string): string | undefined {
    const entete = request.headers.cookie;

    if (!entete) {
      return undefined;
    }

    const cookie = entete
      .split(';')
      .map((partie) => partie.trim())
      .find((partie) => partie.startsWith(`${nom}=`));

    return cookie?.slice(nom.length + 1);
  }

  private estObjet(valeur: unknown): valeur is Record<string, unknown> {
    return (
      typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur)
    );
  }

  private async avecJetonWeb(
    connexion: Promise<unknown>,
    request: Request,
    response: Response,
  ) {
    const resultat = await connexion;

    if (
      !request.headers.origin ||
      typeof resultat !== 'object' ||
      resultat === null ||
      !('refreshToken' in resultat) ||
      typeof resultat.refreshToken !== 'string'
    ) {
      return resultat;
    }

    const { refreshToken, ...corps } = resultat;
    response.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    return corps;
  }
}
