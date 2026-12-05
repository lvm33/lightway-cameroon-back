/** Codes métier du contrat (CodeErreur) : les clients choisissent le message affiché d'après eux. */
export const CODES_ERREUR = {
  VALIDATION: {
    status: 400,
    titre: 'Données invalides',
    detail: 'Un ou plusieurs champs sont invalides.',
  },
  IDENTIFIANT_EXISTANT: {
    status: 409,
    titre: 'Identifiant déjà utilisé',
    detail: 'Un compte existe déjà avec cet identifiant.',
  },
  CODE_INVALIDE: {
    status: 400,
    titre: 'Code invalide',
    detail: 'Le code saisi est incorrect.',
  },
  CODE_EXPIRE: {
    status: 410,
    titre: 'Code expiré',
    detail: 'Le code a expiré. Demandez-en un nouveau.',
  },
  IDENTIFIANTS_INCORRECTS: {
    status: 401,
    titre: 'Identifiants incorrects',
    detail: "L'identifiant ou le mot de passe est incorrect.",
  },
  COMPTE_NON_VERIFIE: {
    status: 403,
    titre: 'Compte non vérifié',
    detail: 'Validez votre compte avec le code reçu avant de vous connecter.',
  },
  COMPTE_SUSPENDU: {
    status: 403,
    titre: 'Compte suspendu',
    detail: 'Ce compte est suspendu.',
  },
  JETON_GOOGLE_INVALIDE: {
    status: 401,
    titre: 'Jeton Google invalide',
    detail: "La connexion avec Google n'a pas pu être vérifiée.",
  },
  SESSION_EXPIREE: {
    status: 401,
    titre: 'Session expirée',
    detail: 'Votre session a expiré. Reconnectez-vous.',
  },
  MOT_DE_PASSE_FAIBLE: {
    status: 400,
    titre: 'Mot de passe trop faible',
    detail:
      'Le mot de passe doit contenir au moins 10 caractères, une majuscule, une minuscule et un chiffre.',
  },
  TROP_DE_TENTATIVES: {
    status: 429,
    titre: 'Trop de tentatives',
    detail: 'Trop de tentatives. Réessayez plus tard.',
  },
  NON_AUTHENTIFIE: {
    status: 401,
    titre: 'Non authentifié',
    detail: "Un jeton d'accès valide est requis.",
  },
  ACCES_INTERDIT: {
    status: 403,
    titre: 'Accès interdit',
    detail: "Vous n'avez pas les droits nécessaires.",
  },
  ROUTE_INCONNUE: {
    status: 404,
    titre: 'Route inconnue',
    detail: "Cette route n'existe pas.",
  },
  ERREUR_INTERNE: {
    status: 500,
    titre: 'Erreur interne',
    detail: 'Une erreur inattendue est survenue.',
  },
} as const;

export type CodeErreur = keyof typeof CODES_ERREUR;

/** Type stable de l'erreur (RFC 9457) : /erreurs/identifiants-incorrects. */
export function typeErreur(code: CodeErreur): string {
  return `/erreurs/${code.toLowerCase().replace(/_/g, '-')}`;
}
