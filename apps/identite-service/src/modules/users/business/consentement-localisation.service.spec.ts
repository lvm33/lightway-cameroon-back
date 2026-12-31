import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { Utilisateur } from '../data-access/entities/utilisateur.entity';
import type {
  FiltreUtilisateurs,
  NouvelUtilisateur,
  PageUtilisateurs,
  UtilisateurRepository,
} from './utilisateur.repository';
import { ConsentementLocalisationService } from './consentement-localisation.service';

const DATE_CONSENTEMENT = new Date('2026-12-31T12:00:00.000Z');

function createUser(consentementLocalisation = false): Utilisateur {
  return {
    id: 'driver-1',
    consentementLocalisation,
    consentementLocalisationLe: consentementLocalisation ? DATE_CONSENTEMENT : null,
  } as Utilisateur;
}

describe('ConsentementLocalisationService', () => {
  let utilisateur: Utilisateur;
  let repository: jest.Mocked<UtilisateurRepository>;
  let service: ConsentementLocalisationService;

  beforeEach(() => {
    utilisateur = createUser();
    repository = {
      trouverParId: jest.fn(
        async (_id: string): Promise<Utilisateur | null> => utilisateur,
      ),
      trouverParIdentifiant: jest.fn(
        async (_identifiant: string): Promise<Utilisateur | null> => null,
      ),
      creer: jest.fn(
        async (_donnees: NouvelUtilisateur): Promise<Utilisateur> => utilisateur,
      ),
      enregistrer: jest.fn(
        async (value: Utilisateur): Promise<Utilisateur> => value,
      ),
      rechercher: jest.fn(
        async (_filtre: FiltreUtilisateurs): Promise<PageUtilisateurs> => ({
          elements: [],
          total: 0,
        }),
      ),
      compterSuperAdministrateursActifs: jest.fn(async () => 0),
      existeSuperAdministrateur: jest.fn(async () => false),
    };
    service = new ConsentementLocalisationService(repository, () => DATE_CONSENTEMENT);
  });

  it('returns the saved consent state and accepted timestamp for the authenticated account', async () => {
    utilisateur = createUser(true);

    await expect(service.lire('driver-1')).resolves.toEqual({
      consentementLocalisation: true,
      consentementLocalisationLe: DATE_CONSENTEMENT.toISOString(),
    });
    expect(repository.trouverParId.mock.calls).toEqual([['driver-1']]);
  });

  it('records consent and its timestamp only when the driver accepts', async () => {
    await expect(service.definir('driver-1', true)).resolves.toEqual({
      consentementLocalisation: true,
      consentementLocalisationLe: DATE_CONSENTEMENT.toISOString(),
    });
    expect(utilisateur.consentementLocalisation).toBe(true);
    expect(repository.enregistrer.mock.calls).toHaveLength(1);
  });

  it('persists refusal and clears the acceptance timestamp', async () => {
    utilisateur = createUser(true);

    await expect(service.definir('driver-1', false)).resolves.toEqual({
      consentementLocalisation: false,
      consentementLocalisationLe: null,
    });
    expect(repository.enregistrer.mock.calls).toHaveLength(1);
  });

  it('does not rewrite an unchanged consent state', async () => {
    await service.definir('driver-1', false);

    expect(repository.enregistrer.mock.calls).toHaveLength(0);
  });

  it('returns not found when the JWT subject has no corresponding account', async () => {
    repository.trouverParId.mockResolvedValueOnce(null);

    await expect(service.lire('missing')).rejects.toMatchObject({
      code: 'UTILISATEUR_INTROUVABLE',
    } satisfies Partial<ErreurMetier>);
  });
});
