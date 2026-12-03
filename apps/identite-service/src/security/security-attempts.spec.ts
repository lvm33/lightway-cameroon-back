import {
  Controller,
  INestApplication,
  Post,
  Body,
  Req,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { Request } from 'express';
import {
  ResultatSecurite,
  TypeEvenementSecurite,
} from '../domain/models/auth-enums';
import { LimiteurTentatives } from './limiteur-tentatives.service';
import { JournalSecuriteService } from './journal-securite.service';
import { SecurityAttempts } from './security-attempts.decorator';
import { SecurityAttemptsGuard } from './security-attempts.guard';
import { SecurityAttemptsInterceptor } from './security-attempts.interceptor';
import { ProblemExceptionFilter } from '../common/problem-exception.filter';
import { TraceIdMiddleware } from '../common/trace-id.middleware';

@Controller('attempt-test')
class AttemptTestController {
  @Post()
  @SecurityAttempts({
    identifiantChamp: 'identifiant',
    successEvent: TypeEvenementSecurite.CONNEXION_REUSSIE,
    failureEvent: TypeEvenementSecurite.CONNEXION_ECHEC,
  })
  attempt(@Body() body: { identifiant: string }, @Req() request: Request) {
    if (body.identifiant === 'failure@example.test') {
      throw new HttpException('failure', HttpStatus.UNAUTHORIZED);
    }
    return { identifiant: body.identifiant, ip: request.ip };
  }
}

describe('SecurityAttempts guard and interceptor', () => {
  let app: INestApplication;
  const limiter = {
    verifier: jest.fn().mockResolvedValue(undefined),
    enregistrerEchec: jest.fn().mockResolvedValue(undefined),
  };
  const journal = {
    enregistrer: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AttemptTestController],
      providers: [
        Reflector,
        SecurityAttemptsGuard,
        SecurityAttemptsInterceptor,
        { provide: LimiteurTentatives, useValue: limiter },
        { provide: JournalSecuriteService, useValue: journal },
      ],
    }).compile();

    app = moduleRef.createNestApplication<App>();
    app.useGlobalGuards(moduleRef.get(SecurityAttemptsGuard));
    app.useGlobalInterceptors(moduleRef.get(SecurityAttemptsInterceptor));
    app.useGlobalFilters(new ProblemExceptionFilter());
    app.use(new TraceIdMiddleware().use.bind(new TraceIdMiddleware()));
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('checks the limiter before the handler and journals success', async () => {
    await request(app.getHttpServer())
      .post('/attempt-test')
      .send({ identifiant: 'aline@example.test' })
      .expect(201)
      .expect(({ body }) =>
        expect(body).toMatchObject({ identifiant: 'aline@example.test' }),
      );

    expect(limiter.verifier).toHaveBeenCalledWith(
      'aline@example.test',
      '127.0.0.1',
    );
    expect(journal.enregistrer).toHaveBeenCalledWith(
      expect.objectContaining({
        type: TypeEvenementSecurite.CONNEXION_REUSSIE,
        identifiantSaisi: 'aline@example.test',
        resultat: ResultatSecurite.SUCCES,
      }),
    );
  });

  it('increments the limiter and journals failure', async () => {
    await request(app.getHttpServer())
      .post('/attempt-test')
      .send({ identifiant: 'failure@example.test' })
      .expect(401);

    expect(limiter.enregistrerEchec).toHaveBeenCalledWith(
      'failure@example.test',
      '127.0.0.1',
    );
    expect(journal.enregistrer).toHaveBeenCalledWith(
      expect.objectContaining({
        type: TypeEvenementSecurite.CONNEXION_ECHEC,
        identifiantSaisi: 'failure@example.test',
        resultat: ResultatSecurite.ECHEC,
      }),
    );
  });
});
