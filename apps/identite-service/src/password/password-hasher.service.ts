import { Injectable, OnModuleInit } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';

@Injectable()
export class PasswordHasherService implements OnModuleInit {
  private readonly options: argon2.HashOptions = {
    type: argon2.argon2id,
    memoryCost: 19 * 1024,
    timeCost: 2,
    parallelism: 1,
  };

  // Le faux hash est préparé dès la création du service.
  private readonly fakeHashPromise: Promise<string> = argon2.hash(
    randomBytes(32).toString('hex'),
    this.options,
  );

  async onModuleInit(): Promise<void> {
    await this.fakeHashPromise;
  }

  // Transforme un mot de passe en empreinte sécurisée.
  async hash(motDePasse: string): Promise<string> {
    return argon2.hash(motDePasse, this.options);
  }

  // Vérifie un mot de passe par rapport à son empreinte.
  async verify(motDePasse: string, empreinte: string): Promise<boolean> {
    return argon2.verify(empreinte, motDePasse);
  }

  // Effectue une vérification lorsque le compte n'existe pas.
  async verifyAgainstFakeHash(motDePasse: string): Promise<boolean> {
    const fakeHash = await this.fakeHashPromise;

    return argon2.verify(fakeHash, motDePasse);
  }
}
