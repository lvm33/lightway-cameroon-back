import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { AppConfig, SecurityConfig } from '../config/app-config';
import {
  ValidationProblemException,
  TooManyAttemptsException,
} from '../common/errors/problem-exception';
import { RedisService } from '../redis/redis.service';

const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES = 5;

@Injectable()
export class LimiteurTentatives {
  private readonly hashKey: string;

  constructor(
    private readonly redis: RedisService,
    config: ConfigService<AppConfig, true>,
  ) {
    const security = config.getOrThrow<SecurityConfig>('security');
    if (!security.attemptLimitHashKey) {
      throw new Error(
        'ATTEMPT_LIMIT_HASH_KEY must be configured before starting the identity service',
      );
    }
    this.hashKey = security.attemptLimitHashKey;
  }

  async verifier(identifiant: string, adresseIp: string): Promise<void> {
    const keys = this.keys(identifiant, adresseIp);
    const [values, ttls] = await Promise.all([
      this.redis.valeurs(keys),
      Promise.all(keys.map((key) => this.redis.ttlSecondes(key))),
    ]);

    const bloque = values.some((value) => Number(value ?? 0) >= MAX_FAILURES);
    if (bloque) {
      throw new TooManyAttemptsException(
        Math.max(1, ...ttls.filter((ttl) => ttl > 0)),
      );
    }
  }

  async enregistrerEchec(
    identifiant: string,
    adresseIp: string,
  ): Promise<void> {
    await Promise.all(
      this.keys(identifiant, adresseIp).map((key) =>
        this.redis.incrementerFenetre(key, WINDOW_SECONDS),
      ),
    );
  }

  private keys(identifiant: string, adresseIp: string): [string, string] {
    if (!identifiant.trim() || !adresseIp.trim()) {
      throw new ValidationProblemException([
        {
          champ: !identifiant.trim() ? 'identifiant' : 'adresseIp',
          message: 'Cette valeur est obligatoire.',
        },
      ]);
    }

    return [
      `auth:tentatives:identifiant:${this.hash(identifiant.trim().toLowerCase())}`,
      `auth:tentatives:ip:${this.hash(adresseIp.trim())}`,
    ];
  }

  private hash(value: string): string {
    return createHmac('sha256', this.hashKey).update(value).digest('hex');
  }
}
