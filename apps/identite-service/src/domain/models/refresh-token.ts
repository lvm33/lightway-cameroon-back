export interface RefreshToken {
  id: string;
  utilisateurId: string;
  hash: string;
  familleId: string;
  appareil: string;
  adresseIp: string;
  creeLe: Date;
  expireLe: Date;
  utilise: boolean;
  revoqueLe: Date | null;
}
