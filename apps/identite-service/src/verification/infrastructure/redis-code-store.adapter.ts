import { Injectable } from '@nestjs/common';
import { RedisConnection } from './redis-connection';
import type {
  CodeStorePort,
  ResultatReservationCode,
  ResultatVerificationCode,
} from '../domain/code.types';

const DUREE_CODE_SECONDES = 600;
const DUREE_VERROU_SECONDES = 900;

const SCRIPT_ENREGISTREMENT = `
if redis.call('EXISTS', KEYS[2]) == 1 then
  return 0
end

redis.call(
  'SET',
  KEYS[1],
  cjson.encode({ empreinte = ARGV[1], essais = 0, operationId = ARGV[3] }),
  'EX',
  ARGV[2]
)

return 1
`;

const SCRIPT_VERIFICATION = `
if redis.call('EXISTS', KEYS[2]) == 1 then
  return 3
end

local contenu = redis.call('GET', KEYS[1])

if not contenu then
  return 2
end

local donnees = cjson.decode(contenu)

if donnees.reservationToken then
  return 4
end

if donnees.empreinte == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 1
end

donnees.essais = donnees.essais + 1

if donnees.essais >= 5 then
  redis.call('DEL', KEYS[1])
  redis.call('SET', KEYS[2], '1', 'EX', ARGV[2])
  return 3
end

redis.call('SET', KEYS[1], cjson.encode(donnees), 'KEEPTTL')

return 0
`;

const SCRIPT_RESERVATION = `
if redis.call('EXISTS', KEYS[2]) == 1 then
  return {3, ''}
end

local contenu = redis.call('GET', KEYS[1])

if not contenu then
  return {2, ''}
end

local donnees = cjson.decode(contenu)
local maintenant = tonumber(redis.call('TIME')[1])

if donnees.reservationToken and tonumber(donnees.reservationExpiresAt or 0) > maintenant then
  return {4, ''}
end

if not donnees.operationId then
  return {4, ''}
end

if donnees.empreinte == ARGV[1] then
  donnees.reservationToken = ARGV[2]
  donnees.reservationExpiresAt = maintenant + tonumber(ARGV[3])
  redis.call('SET', KEYS[1], cjson.encode(donnees), 'KEEPTTL')
  return {1, donnees.operationId}
end

donnees.essais = donnees.essais + 1

if donnees.essais >= 5 then
  redis.call('DEL', KEYS[1])
  redis.call('SET', KEYS[2], '1', 'EX', ARGV[4])
  return {3, ''}
end

redis.call('SET', KEYS[1], cjson.encode(donnees), 'KEEPTTL')
return {0, ''}
`;

const SCRIPT_FINALISER_RESERVATION = `
local contenu = redis.call('GET', KEYS[1])
if not contenu then
  return 0
end

local donnees = cjson.decode(contenu)
if donnees.operationId ~= ARGV[1] or donnees.reservationToken ~= ARGV[2] then
  return 0
end

redis.call('DEL', KEYS[1])
return 1
`;

const SCRIPT_LIBERER_RESERVATION = `
local contenu = redis.call('GET', KEYS[1])
if not contenu then
  return 0
end

local donnees = cjson.decode(contenu)
if donnees.reservationToken ~= ARGV[1] then
  return 0
end

donnees.reservationToken = nil
donnees.reservationExpiresAt = nil
redis.call('SET', KEYS[1], cjson.encode(donnees), 'KEEPTTL')
return 1
`;

@Injectable()
export class RedisCodeStoreAdapter implements CodeStorePort {
  constructor(private readonly redis: RedisConnection) {}

  async enregistrer(
    cle: string,
    empreinte: string,
    operationId: string,
  ): Promise<void> {
    const cleVerrou = `${cle}:verrou`;

    const resultat = await this.redis.client.eval(SCRIPT_ENREGISTREMENT, {
      keys: [cle, cleVerrou],
      arguments: [empreinte, String(DUREE_CODE_SECONDES), operationId],
    });

    if (Number(resultat) === 0) {
      throw new Error(
        'Trop de tentatives. Réessayez après le délai de sécurité.',
      );
    }
  }

  async verifier(
    cle: string,
    empreinte: string,
  ): Promise<ResultatVerificationCode> {
    const resultat = await this.redis.client.eval(SCRIPT_VERIFICATION, {
      keys: [cle, `${cle}:verrou`],
      arguments: [empreinte, String(DUREE_VERROU_SECONDES)],
    });

    switch (Number(resultat)) {
      case 1:
        return 'VERIFIE';
      case 0:
      case 4:
        return 'INVALIDE';
      case 3:
        return 'TROP_DE_TENTATIVES';
      default:
        return 'EXPIRE';
    }
  }

  async reserver(
    cle: string,
    empreinte: string,
    reservationId: string,
  ): Promise<ResultatReservationCode> {
    const resultat = await this.redis.client.eval(SCRIPT_RESERVATION, {
      keys: [cle, `${cle}:verrou`],
      arguments: [
        empreinte,
        reservationId,
        '60',
        String(DUREE_VERROU_SECONDES),
      ],
    });

    if (
      !Array.isArray(resultat) ||
      typeof resultat[0] !== 'number' ||
      typeof resultat[1] !== 'string'
    ) {
      throw new Error(
        'Résultat Redis invalide lors de la réservation du code.',
      );
    }

    switch (resultat[0]) {
      case 1:
        return { resultat: 'VERIFIE', operationId: resultat[1] };
      case 0:
        return { resultat: 'INVALIDE' };
      case 2:
        return { resultat: 'EXPIRE' };
      case 3:
        return { resultat: 'TROP_DE_TENTATIVES' };
      case 4:
        return { resultat: 'OCCUPE' };
      default:
        throw new Error('Code de résultat Redis inattendu.');
    }
  }

  async finaliserReservation(
    cle: string,
    operationId: string,
    reservationId: string,
  ): Promise<boolean> {
    const resultat = await this.redis.client.eval(
      SCRIPT_FINALISER_RESERVATION,
      {
        keys: [cle],
        arguments: [operationId, reservationId],
      },
    );

    return Number(resultat) === 1;
  }

  async libererReservation(
    cle: string,
    reservationId: string,
  ): Promise<boolean> {
    const resultat = await this.redis.client.eval(SCRIPT_LIBERER_RESERVATION, {
      keys: [cle],
      arguments: [reservationId],
    });

    return Number(resultat) === 1;
  }
}
