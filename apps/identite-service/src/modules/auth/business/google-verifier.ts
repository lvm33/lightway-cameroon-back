export const GOOGLE_VERIFIER = Symbol('GOOGLE_VERIFIER');

/** Identité extraite d'un idToken Google vérifié. */
export interface ProfilGoogle {
  /** Identifiant Google stable (claim `sub`). */
  id: string;
  email: string | null;
  emailVerifie: boolean;
  prenom: string | null;
  nom: string | null;
}

/** Vérifie signature, émetteur, audience et expiration ; lève JETON_GOOGLE_INVALIDE sinon. */
export interface GoogleVerifier {
  verifier(idToken: string): Promise<ProfilGoogle>;
}
