export const ROLES = [
  'CONDUCTEUR',
  'ADMINISTRATEUR',
  'SUPER_ADMINISTRATEUR',
] as const;
export type Role = (typeof ROLES)[number];

/** Langue des messages envoyés au compte (codes, e-mails). Français par défaut. */
export const LANGUES = ['fr', 'en'] as const;
export type Langue = (typeof LANGUES)[number];

export const STATUTS = ['EN_ATTENTE', 'ACTIF', 'SUSPENDU', 'SUPPRIME'] as const;
export type StatutCompte = (typeof STATUTS)[number];

export const FOURNISSEURS = ['GOOGLE'] as const;
export type Fournisseur = (typeof FOURNISSEURS)[number];
