import { Test, TestingModule } from '@nestjs/testing';
import { IdentiteServiceController } from './identite-service.controller';
import { IdentiteServiceService } from './identite-service.service';

describe('IdentiteServiceController', () => {
  let identiteServiceController: IdentiteServiceController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [IdentiteServiceController],
      providers: [IdentiteServiceService],
    }).compile();

    identiteServiceController = app.get<IdentiteServiceController>(IdentiteServiceController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(identiteServiceController.getHello()).toBe('Hello World!');
    });
  });
});
