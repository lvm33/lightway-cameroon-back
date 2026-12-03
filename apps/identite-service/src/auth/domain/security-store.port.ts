export interface SecurityStorePort {
  incrementRateLimit(cle: string, dureeSecondes: number): Promise<number>;
  revoquerJetonAcces(jti: string, dureeSecondes: number): Promise<void>;
  jetonAccesRevoque(jti: string): Promise<boolean>;
}
