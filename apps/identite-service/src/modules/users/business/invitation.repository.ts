export const INVITATION_REPOSITORY = Symbol('INVITATION_REPOSITORY');

export interface NouvelleInvitation {
  utilisateurId: string;
  /** Empreinte SHA-256 (hexadécimal) du jeton : le jeton lui-même n'est jamais stocké. */
  empreinte: string;
  expireLe: Date;
  creePar: string | null;
}

/** Invitations des administrateurs (lien d'activation à usage unique). */
export interface InvitationRepository {
  /** Enregistre l'invitation et annule les précédentes du même compte. */
  remplacer(invitation: NouvelleInvitation): Promise<void>;
  /**
   * Consomme l'invitation encore valide qui porte cette empreinte ; renvoie l'identifiant du
   * compte, ou null si elle est inconnue, expirée ou déjà utilisée. Une seule requête
   * concurrente peut réussir.
   */
  consommer(empreinte: string, maintenant: Date): Promise<string | null>;
  annuler(utilisateurId: string): Promise<void>;
}
