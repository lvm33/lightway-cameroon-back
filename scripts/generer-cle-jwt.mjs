#!/usr/bin/env node
// Génère une clé privée RS256 (PKCS#8) pour identite-service : <dossier>/<kid>.pem.
// Usage : npm run keys:generate -- [dossier] [kid]
// Par défaut : ./secrets/jwt et un kid daté (2026-12-a). Ne jamais versionner ces fichiers.
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dossier = resolve(process.argv[2] ?? 'secrets/jwt');
const kid = process.argv[3] ?? `${new Date().toISOString().slice(0, 7)}-a`;
if (!/^[\w.-]{1,64}$/.test(kid)) {
  console.error(`kid invalide : ${kid}`);
  process.exit(1);
}
const fichier = join(dossier, `${kid}.pem`);
if (existsSync(fichier)) {
  console.error(`${fichier} existe déjà : choisissez un autre kid.`);
  process.exit(1);
}
mkdirSync(dossier, { recursive: true });
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
writeFileSync(fichier, privateKey.export({ type: 'pkcs8', format: 'pem' }), {
  mode: 0o600,
});
console.log(`Clé créée : ${fichier}`);
console.log(`JWT_KEYS_DIR=${dossier}`);
console.log(`JWT_ACTIVE_KID=${kid}`);
