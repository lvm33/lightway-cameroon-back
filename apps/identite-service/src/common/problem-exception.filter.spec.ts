import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { ValidationProblemException } from './errors/problem-exception';
import { ProblemExceptionFilter } from './problem-exception.filter';
import { TraceIdMiddleware } from './trace-id.middleware';

@Controller('problem-test')
class ProblemTestController {
  @Get('validation')
  validation(): never {
    throw new ValidationProblemException([
      { champ: 'identifiant', message: 'Adresse invalide.' },
    ]);
  }

  @Get('unexpected')
  unexpected(): never {
    throw new Error('password=must-not-be-returned');
  }
}

describe('ProblemExceptionFilter', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProblemTestController],
    }).compile();
    app = moduleRef.createNestApplication<App>();
    app.useGlobalFilters(new ProblemExceptionFilter());
    const traceMiddleware = new TraceIdMiddleware();
    app.use(traceMiddleware.use.bind(traceMiddleware));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('emits field validation errors as application/problem+json with traceId', async () => {
    const response = await request(app.getHttpServer())
      .get('/problem-test/validation')
      .expect(400)
      .expect('Content-Type', /application\/problem\+json/);

    expect(response.body).toMatchObject({
      type: '/erreurs/validation',
      title: 'Données invalides',
      status: 400,
      code: 'VALIDATION',
      detail: 'Un ou plusieurs champs sont invalides.',
      instance: '/problem-test/validation',
      erreurs: [{ champ: 'identifiant', message: 'Adresse invalide.' }],
    });
    expect(response.body.traceId).toBe(response.headers['x-trace-id']);
  });

  it('does not expose unexpected exception messages', async () => {
    const response = await request(app.getHttpServer())
      .get('/problem-test/unexpected?token=secret')
      .expect(500)
      .expect('Content-Type', /application\/problem\+json/);

    expect(response.body).toMatchObject({
      code: 'ERREUR_INTERNE',
      status: 500,
      instance: '/problem-test/unexpected',
    });
    expect(JSON.stringify(response.body)).not.toContain('password');
    expect(JSON.stringify(response.body)).not.toContain('secret');
    expect(response.body.traceId).toBe(response.headers['x-trace-id']);
  });
});
