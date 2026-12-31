import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AjouterFavoriDto, RenommerFavoriDto } from './favoris.dto';

describe('Favoris DTO validation', () => {
  it('accepts a complete place with valid coordinates', () => {
    const dto = plainToInstance(AjouterFavoriDto, {
      placeId: 'here:place:123',
      customName: ' Maison ',
      name: 'Bonapriso',
      address: 'Douala, Cameroun',
      coordinates: { latitude: 4.03, longitude: 9.7 },
    });

    expect(validateSync(dto)).toEqual([]);
    expect(dto.customName).toBe('Maison');
  });

  it('rejects invalid coordinates and blank names after trimming', () => {
    const dto = plainToInstance(AjouterFavoriDto, {
      placeId: 'here:place:123',
      customName: '  ',
      name: 'Bonapriso',
      address: 'Douala, Cameroun',
      coordinates: { latitude: 91, longitude: 9.7 },
    });

    expect(validateSync(dto).map((error) => error.property).sort()).toEqual([
      'coordinates',
      'customName',
    ]);
  });

  it('requires a non-blank personalized rename', () => {
    const dto = plainToInstance(RenommerFavoriDto, { customName: '   ' });
    expect(validateSync(dto).map((error) => error.property)).toEqual([
      'customName',
    ]);
  });

  it('rejects a missing coordinate object', () => {
    const dto = plainToInstance(AjouterFavoriDto, {
      placeId: 'here:place:123',
      customName: 'Maison',
      name: 'Bonapriso',
      address: 'Douala, Cameroun',
    });
    expect(validateSync(dto).map((error) => error.property)).toContain(
      'coordinates',
    );
  });
});
