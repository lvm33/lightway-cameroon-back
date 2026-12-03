export const ROLES = [
  'CONDUCTEUR',
  'ADMINISTRATEUR',
  'SUPER_ADMINISTRATEUR',
] as const;
export type Role = (typeof ROLES)[number];

export const STATUTS = ['EN_ATTENTE', 'ACTIF', 'SUSPENDU', 'SUPPRIME'] as const;
export type StatutCompte = (typeof STATUTS)[number];

export const FOURNISSEURS = ['GOOGLE'] as const;
export type Fournisseur = (typeof FOURNISSEURS)[number];
