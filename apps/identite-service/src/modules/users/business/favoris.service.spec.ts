import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type {
  FavoriLieuRepository,
  NouveauFavoriLieu,
} from './favori-lieu.repository';
import { FavoriLieu } from '../data-access/entities/favori-lieu.entity';
import { FavorisService } from './favoris.service';

class FavorisEnMemoire implements FavoriLieuRepository {
  readonly lignes: FavoriLieu[] = [];

  listerParUtilisateur(utilisateurId: string): Promise<FavoriLieu[]> {
    return Promise.resolve(
      this.lignes.filter((favori) => favori.utilisateurId === utilisateurId),
    );
  }

  trouverParUtilisateurEtLieu(
    utilisateurId: string,
    placeId: string,
  ): Promise<FavoriLieu | null> {
    return Promise.resolve(
      this.lignes.find(
        (favori) =>
          favori.utilisateurId === utilisateurId && favori.placeId === placeId,
      ) ?? null,
    );
  }

  trouverParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<FavoriLieu | null> {
    return Promise.resolve(
      this.lignes.find(
        (favori) =>
          favori.id === id && favori.utilisateurId === utilisateurId,
      ) ?? null,
    );
  }

  supprimerParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<boolean> {
    const index = this.lignes.findIndex(
      (favori) => favori.id === id && favori.utilisateurId === utilisateurId,
    );
    if (index < 0) return Promise.resolve(false);
    this.lignes.splice(index, 1);
    return Promise.resolve(true);
  }

  creer(donnees: NouveauFavoriLieu): Promise<FavoriLieu> {
    const favori = Object.assign(new FavoriLieu(), {
      ...donnees,
      id: `favorite-${this.lignes.length + 1}`,
      creeLe: new Date('2026-01-01T00:00:00.000Z'),
      modifieLe: new Date('2026-01-01T00:00:00.000Z'),
    });
    this.lignes.push(favori);
    return Promise.resolve(favori);
  }

  enregistrer(favori: FavoriLieu): Promise<FavoriLieu> {
    return Promise.resolve(favori);
  }
}

describe('FavorisService', () => {
  let repository: FavorisEnMemoire;
  let service: FavorisService;

  beforeEach(() => {
    repository = new FavorisEnMemoire();
    service = new FavorisService(repository);
  });

  it('associates a created favorite with the authenticated user and preserves place data', async () => {
    const favori = await service.ajouter('driver-1', {
      placeId: 'here:place:123',
      customName: 'Maison',
      name: 'Bonapriso',
      address: 'Douala, Cameroun',
      coordinates: { latitude: 4.03, longitude: 9.7 },
      category: 'quartier',
    });

    expect(favori).toMatchObject({
      utilisateurId: 'driver-1',
      placeId: 'here:place:123',
      customName: 'Maison',
      name: 'Bonapriso',
      address: 'Douala, Cameroun',
      latitude: 4.03,
      longitude: 9.7,
      category: 'quartier',
    });
  });

  it('lists only the authenticated user favorites and rejects duplicate places', async () => {
    await service.ajouter('driver-1', {
      placeId: 'here:shared',
      customName: 'Maison',
      name: 'Bonapriso',
      address: 'Douala',
      coordinates: { latitude: 4.03, longitude: 9.7 },
    });
    await service.ajouter('driver-2', {
      placeId: 'here:shared',
      customName: 'Bureau',
      name: 'Bonapriso',
      address: 'Douala',
      coordinates: { latitude: 4.03, longitude: 9.7 },
    });

    await expect(service.lister('driver-1')).resolves.toHaveLength(1);
    await expect(
      service.ajouter('driver-1', {
        placeId: 'here:shared',
        customName: 'Autre nom',
        name: 'Bonapriso',
        address: 'Douala',
        coordinates: { latitude: 4.03, longitude: 9.7 },
      }),
    ).rejects.toMatchObject({ code: 'FAVORI_DEJA_ENREGISTRE' } satisfies Partial<ErreurMetier>);
  });

  it('renames only a favorite owned by the authenticated user', async () => {
    const ownFavorite = await service.ajouter('driver-1', {
      placeId: 'here:owned',
      customName: 'Maison',
      name: 'Bonapriso',
      address: 'Douala',
      coordinates: { latitude: 4.03, longitude: 9.7 },
    });
    await service.ajouter('driver-2', {
      placeId: 'here:other',
      customName: 'Bureau',
      name: 'Akwa',
      address: 'Douala',
      coordinates: { latitude: 4.04, longitude: 9.7 },
    });

    await expect(
      service.renommer('driver-1', ownFavorite.id, 'Maison principale'),
    ).resolves.toMatchObject({ customName: 'Maison principale' });
    await expect(
      service.renommer('driver-1', 'favorite-2', 'Renommé'),
    ).rejects.toMatchObject({ code: 'FAVORI_INTROUVABLE' });
  });

  it('deletes only a favorite owned by the authenticated user', async () => {
    const ownFavorite = await service.ajouter('driver-1', {
      placeId: 'here:owned',
      customName: 'Maison',
      name: 'Bonapriso',
      address: 'Douala',
      coordinates: { latitude: 4.03, longitude: 9.7 },
    });
    const otherFavorite = await service.ajouter('driver-2', {
      placeId: 'here:other',
      customName: 'Bureau',
      name: 'Akwa',
      address: 'Douala',
      coordinates: { latitude: 4.04, longitude: 9.7 },
    });

    await expect(
      service.supprimer('driver-1', otherFavorite.id),
    ).rejects.toMatchObject({ code: 'FAVORI_INTROUVABLE' });
    await expect(service.lister('driver-2')).resolves.toHaveLength(1);
    await expect(
      service.supprimer('driver-1', ownFavorite.id),
    ).resolves.toBeUndefined();
    await expect(service.lister('driver-1')).resolves.toHaveLength(0);
    await expect(
      service.supprimer('driver-1', ownFavorite.id),
    ).rejects.toMatchObject({ code: 'FAVORI_INTROUVABLE' });
  });
});
