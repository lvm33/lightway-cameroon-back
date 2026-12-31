import { type CodeErreur, CODES_ERREUR } from './code-erreur';

export interface ErreurChamp {
  champ: string;
  message: string;
}

/**
 * Exception métier typée : porte le code du contrat, et éventuellement le délai d'attente
 * (429) ou le détail par champ (VALIDATION). Le filtre global la traduit en Problem Details.
 */
export class ErreurMetier extends Error {
  readonly status: number;

  constructor(
    readonly code: CodeErreur,
    readonly options: {
      detail?: string;
      retryAfter?: number;
      erreurs?: ErreurChamp[];
    } = {},
  ) {
    super(options.detail ?? CODES_ERREUR[code].detail);
    this.name = 'ErreurMetier';
    this.status = CODES_ERREUR[code].status;
  }
}
