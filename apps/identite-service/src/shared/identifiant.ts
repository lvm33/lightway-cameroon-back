/** Identifiant de connexion : adresse e-mail ou numéro de téléphone E.164. */
export type Canal = 'EMAIL' | 'SMS';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164 = /^\+[1-9]\d{7,14}$/;

/** E-mail en minuscules sans espaces, ou numéro E.164 sans espaces ni séparateurs. */
export function normaliserIdentifiant(brut: string): string {
  const sansEspaces = brut.trim().replace(/\s+/g, '');
  if (sansEspaces.includes('@')) return sansEspaces.toLowerCase();
  return sansEspaces.replace(/[-.()]/g, '');
}

export function estIdentifiantValide(brut: string): boolean {
  const id = normaliserIdentifiant(brut);
  return id.length <= 254 && (EMAIL.test(id) || E164.test(id));
}

export function canalDe(identifiant: string): Canal {
  return identifiant.includes('@') ? 'EMAIL' : 'SMS';
}

/** Version masquée pour les journaux : ai•••@exemple.cm, +2376•••••42. */
export function masquerIdentifiant(identifiant: string): string {
  if (identifiant.includes('@')) {
    const [local, domaine] = identifiant.split('@');
    return `${local.slice(0, 2)}•••@${domaine}`;
  }
  return `${identifiant.slice(0, 5)}•••••${identifiant.slice(-2)}`;
}
