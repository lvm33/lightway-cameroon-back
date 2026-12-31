/** Codes métier du contrat (CodeErreur) : les clients choisissent le message affiché d'après eux. */
export const CODES_ERREUR = {
  VALIDATION: {
    status: 400,
    titre: 'Données invalides',
    detail: 'Un ou plusieurs champs sont invalides.',
  },
  HORS_ZONE_COUVERTE: {
    status: 422,
    titre: 'Hors de la zone couverte',
    detail: "Le départ ou la destination n'est pas au Cameroun.",
  },
  AUCUN_ITINERAIRE: {
    status: 422,
    titre: 'Aucun itinéraire',
    detail: 'Aucune route ne relie ces deux points.',
  },
  MOTEUR_ROUTAGE_INDISPONIBLE: {
    status: 503,
    titre: 'Moteur de routage indisponible',
    detail: "Le calcul d'itinéraire est momentanément indisponible.",
  },
  TROP_DE_TENTATIVES: {
    status: 429,
    titre: 'Trop de demandes',
    detail: 'Trop de demandes. Réessayez plus tard.',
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

/** Type stable de l'erreur (RFC 9457) : /erreurs/aucun-itineraire. */
export function typeErreur(code: CodeErreur): string {
  return `/erreurs/${code.toLowerCase().replace(/_/g, '-')}`;
}
