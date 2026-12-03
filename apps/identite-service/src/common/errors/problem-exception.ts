import { HttpException } from '@nestjs/common';

export type ProblemCode =
  | 'VALIDATION'
  | 'IDENTIFIANT_EXISTANT'
  | 'CODE_INVALIDE'
  | 'CODE_EXPIRE'
  | 'IDENTIFIANTS_INCORRECTS'
  | 'COMPTE_NON_VERIFIE'
  | 'COMPTE_SUSPENDU'
  | 'JETON_GOOGLE_INVALIDE'
  | 'SESSION_EXPIREE'
  | 'MOT_DE_PASSE_FAIBLE'
  | 'TROP_DE_TENTATIVES'
  | 'NON_AUTHENTIFIE'
  | 'ACCES_INTERDIT'
  | 'ERREUR_INTERNE';

export interface FieldError {
  champ: string;
  message: string;
}

export interface ProblemDefinition {
  code: ProblemCode;
  title: string;
  status: number;
  detail: string;
  errors?: FieldError[];
}

export class ProblemException extends HttpException {
  constructor(
    readonly problem: ProblemDefinition,
    readonly retryAfterSeconds?: number,
  ) {
    super(problem.detail, problem.status);
  }
}

export class ValidationProblemException extends ProblemException {
  constructor(errors: FieldError[]) {
    super({
      code: 'VALIDATION',
      title: 'Données invalides',
      status: 400,
      detail: 'Un ou plusieurs champs sont invalides.',
      errors,
    });
  }
}

export class IdentifiantExistantException extends ProblemException {
  constructor() {
    super({
      code: 'IDENTIFIANT_EXISTANT',
      title: 'Identifiant déjà utilisé',
      status: 409,
      detail: 'Un compte existe déjà avec cet identifiant.',
    });
  }
}

export class CodeInvalideException extends ProblemException {
  constructor() {
    super({
      code: 'CODE_INVALIDE',
      title: 'Code invalide',
      status: 400,
      detail: 'Le code saisi est incorrect.',
    });
  }
}

export class CodeExpireException extends ProblemException {
  constructor() {
    super({
      code: 'CODE_EXPIRE',
      title: 'Code expiré',
      status: 410,
      detail: 'Le code a expiré. Demandez-en un nouveau.',
    });
  }
}

export class IdentifiantsIncorrectsException extends ProblemException {
  constructor() {
    super({
      code: 'IDENTIFIANTS_INCORRECTS',
      title: 'Identifiants incorrects',
      status: 401,
      detail: 'L’identifiant ou le mot de passe est incorrect.',
    });
  }
}

export class CompteNonVerifieException extends ProblemException {
  constructor() {
    super({
      code: 'COMPTE_NON_VERIFIE',
      title: 'Compte non vérifié',
      status: 403,
      detail: 'Validez votre compte avant de vous connecter.',
    });
  }
}

export class CompteSuspenduException extends ProblemException {
  constructor() {
    super({
      code: 'COMPTE_SUSPENDU',
      title: 'Compte suspendu',
      status: 403,
      detail: 'Ce compte est suspendu.',
    });
  }
}

export class JetonGoogleInvalideException extends ProblemException {
  constructor() {
    super({
      code: 'JETON_GOOGLE_INVALIDE',
      title: 'Jeton Google invalide',
      status: 401,
      detail: 'Le jeton Google est invalide ou expiré.',
    });
  }
}

export class MotDePasseFaibleException extends ProblemException {
  constructor() {
    super({
      code: 'MOT_DE_PASSE_FAIBLE',
      title: 'Mot de passe trop faible',
      status: 400,
      detail: 'Le mot de passe ne respecte pas les critères requis.',
    });
  }
}

export class AuthenticationRequiredException extends ProblemException {
  constructor() {
    super({
      code: 'NON_AUTHENTIFIE',
      title: 'Authentification requise',
      status: 401,
      detail: 'Un jeton d’accès valide est requis.',
    });
  }
}

export class AccessForbiddenException extends ProblemException {
  constructor() {
    super({
      code: 'ACCES_INTERDIT',
      title: 'Accès interdit',
      status: 403,
      detail: 'Vous ne disposez pas des droits nécessaires.',
    });
  }
}

export class SessionExpiredException extends ProblemException {
  constructor() {
    super({
      code: 'SESSION_EXPIREE',
      title: 'Session expirée',
      status: 401,
      detail: 'Votre session a expiré. Reconnectez-vous.',
    });
  }
}

export class TooManyAttemptsException extends ProblemException {
  constructor(retryAfterSeconds: number) {
    super(
      {
        code: 'TROP_DE_TENTATIVES',
        title: 'Trop de tentatives',
        status: 429,
        detail: 'Trop de tentatives. Réessayez après le délai indiqué.',
      },
      retryAfterSeconds,
    );
  }
}
