import { BadRequestException } from '@nestjs/common';
import { ConduiteController } from './conduite.controller';
import { ConduiteService } from './conduite.service';

describe('ConduiteController', () => {
  const service = {
    searchPlaces: jest.fn().mockResolvedValue([]),
    searchNearby: jest.fn().mockResolvedValue([]),
    planRoute: jest.fn().mockResolvedValue({ alternatives: [] }),
  };
  const controller = new ConduiteController(service as unknown as ConduiteService);
  beforeEach(() => jest.clearAllMocks());

  it('requires a useful place query', () => {
    expect(() => controller.searchPlaces('  ', undefined, undefined)).toThrow(BadRequestException);
    expect(service.searchPlaces).not.toHaveBeenCalled();
  });
  it('trims and forwards the place query with a manual origin bias', async () => {
    await controller.searchPlaces('  Douala  ', '4.05', '9.7');
    expect(service.searchPlaces).toHaveBeenCalledWith('Douala', { latitude: 4.05, longitude: 9.7 });
  });
  it('rejects invalid coordinates before routing', () => {
    expect(() => controller.planRoute('95', '9.7', '3.8', '11.5')).toThrow(BadRequestException);
    expect(service.planRoute).not.toHaveBeenCalled();
  });
  it('passes selected place coordinates to the routing service', async () => {
    await controller.planRoute('4.05', '9.7', '3.87', '11.52');
    expect(service.planRoute).toHaveBeenCalledWith({ latitude: 4.05, longitude: 9.7 }, { latitude: 3.87, longitude: 11.52 });
  });
  it('validates nearby service category and sorts from the manual point', async () => {
    await controller.searchNearby('fuel', '4.05', '9.7');
    expect(service.searchNearby).toHaveBeenCalledWith('fuel', { latitude: 4.05, longitude: 9.7 });
    expect(() => controller.searchNearby('unknown', '4.05', '9.7')).toThrow(BadRequestException);
  });
});