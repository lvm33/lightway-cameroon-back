import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { RedisConnection } from '../../verification/infrastructure/redis-connection';
import type { SecurityStorePort } from '../domain/security-store.port';

const SCRIPT_INCREMENTER_LIMITE = `
local compteur = redis.call('INCR', KEYS[1])
if compteur == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return compteur
`;

@Injectable()
export class RedisSecurityStoreAdapter implements SecurityStorePort {
  constructor(private readonly redis: RedisConnection) {}

  async incrementRateLimit(
    cle: string,
    dureeSecondes: number,
  ): Promise<number> {
    const cleHachee = createHash('sha256').update(cle).digest('hex');
    const resultat = await this.redis.client.eval(SCRIPT_INCREMENTER_LIMITE, {
      keys: [`securite:limite:${cleHachee}`],
      arguments: [String(dureeSecondes)],
    });

    return Number(resultat);
  }

  async revoquerJetonAcces(jti: string, dureeSecondes: number): Promise<void> {
    if (dureeSecondes <= 0) {
      return;
    }

    await this.redis.client.set(`securite:jti-revoque:${jti}`, '1', {
      EX: dureeSecondes,
    });
  }

  async jetonAccesRevoque(jti: string): Promise<boolean> {
    return (await this.redis.client.exists(`securite:jti-revoque:${jti}`)) > 0;
  }
}
