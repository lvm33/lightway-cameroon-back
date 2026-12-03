/** Règle de robustesse du contrat : 10 caractères au moins, une majuscule, une minuscule, un chiffre. */
export const REGLE_MOT_DE_PASSE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/;

export function estMotDePasseRobuste(motDePasse: string): boolean {
  return REGLE_MOT_DE_PASSE.test(motDePasse);
}
