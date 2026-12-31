import { parseArgs } from 'node:util';
import { Logger, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ErreurMetier } from '../shared/erreurs/erreur-metier';
import { AmorcageSuperAdministrateurService } from '../modules/users/business/amorcage-super-administrateur.service';
import { ComptesCliModule } from './comptes-cli.module';

const COMMANDE_SUPER_ADMIN = 'creer-super-admin';

const AIDE = `Usage : node dist/apps/identite-service/main ${COMMANDE_SUPER_ADMIN} --email <adresse> --prenom <prénom> --nom <nom> [--langue fr|en]

Crée le premier super-administrateur et lui envoie un lien d'activation (affiché dans le
journal si NOTIFICATION_ADAPTER=console). Sans effet si un super-administrateur existe déjà ;
relancée pour le même compte pas encore activé, la commande renvoie le lien.`;

/** Commande d'exploitation : renvoie le code de sortie du processus. */
export async function creerSuperAdministrateur(
  argv: string[],
): Promise<number> {
  let valeurs: Record<string, string | undefined>;
  try {
    ({ values: valeurs } = parseArgs({
      args: argv,
      options: {
        email: { type: 'string' },
        prenom: { type: 'string' },
        nom: { type: 'string' },
        langue: { type: 'string' },
      },
      strict: true,
    }));
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${AIDE}`);
    return 2;
  }
  const { email, prenom, nom, langue } = valeurs;
  if (!email || !prenom || !nom || (langue && !['fr', 'en'].includes(langue))) {
    console.error(AIDE);
    return 2;
  }

  let app: INestApplicationContext;
  try {
    app = await NestFactory.createApplicationContext(ComptesCliModule, {
      logger: ['warn', 'error'],
      abortOnError: false,
    });
  } catch (error) {
    console.error(
      `Connexion à la base impossible : ${(error as Error).message}. Vérifiez DATABASE_* dans .env.`,
    );
    return 1;
  }
  // Démarrage silencieux, puis journal visible : l'adaptateur console y écrit le lien.
  Logger.overrideLogger(['log', 'warn', 'error']);
  try {
    const resultat = await app.get(AmorcageSuperAdministrateurService).creer({
      email,
      prenom,
      nom,
      langue: langue as 'fr' | 'en' | undefined,
    });
    if (resultat.statut === 'deja-present') {
      console.log(
        'Un super-administrateur existe déjà : créez les autres comptes depuis l’administration web.',
      );
      return 0;
    }
    console.log(
      resultat.statut === 'cree'
        ? `Super-administrateur créé (${resultat.utilisateurId}).`
        : `Compte déjà créé et pas encore activé (${resultat.utilisateurId}) : nouveau lien.`,
    );
    if (!resultat.invitationEnvoyee) {
      console.error(
        "Le lien d'activation n'a pas pu être envoyé : vérifiez la configuration SMTP puis relancez la commande.",
      );
      return 1;
    }
    console.log(`Lien d'activation envoyé à ${email} (valable 72 heures).`);
    return 0;
  } catch (error) {
    console.error(
      error instanceof ErreurMetier
        ? `${error.code} : ${error.message}`
        : (error as Error).message,
    );
    return 1;
  } finally {
    await app.close();
  }
}
