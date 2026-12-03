import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CodeService } from '../../verification/application/code.service';
import { NotificationService } from '../../notifications/application/notification.service';
import { PasswordHasherService } from '../../password/password-hasher.service';
import {
  UserEntity,
  type UserChannel,
  type UserRole,
} from '../../database/entities/user.entity';
import { SECURITY_STORE } from '../auth.tokens';
import type { SecurityStorePort } from '../domain/security-store.port';
import { UsersRepository } from '../infrastructure/users.repository';
import { SessionService } from './session.service';

interface InscriptionDto {
  nom: string;
  prenom: string;
  identifiant: string;
  motDePasse: string;
  accepteConditions: true;
  consentementLocalisation: boolean;
}

interface ConnexionDto {
  identifiant: string;
  motDePasse: string;
  appareil: string;
}

interface VerificationSecondFacteurDto {
  identifiant: string;
  code: string;
  appareil: string;
}

interface DemandeReinitialisationDto {
  identifiant: string;
}

interface ReinitialisationMotDePasseDto {
  identifiant: string;
  code: string;
  nouveauMotDePasse: string;
}

const MESSAGE_CODE_INVALIDE = 'Code invalide ou expiré.';
const REGEX_MOT_DE_PASSE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly inscriptionsParIp = new Map<string, number[]>();
  private readonly echecsConnexion = new Map<string, number[]>();

  constructor(
    private readonly codes: CodeService,
    private readonly notifications: NotificationService,
    private readonly hasher: PasswordHasherService,
    private readonly utilisateurs: UsersRepository,
    private readonly sessions: SessionService,
    @Inject(SECURITY_STORE)
    private readonly securityStore: SecurityStorePort,
  ) {}

  async inscrire(dto: unknown, ip: string) {
    this.validerInscription(dto);
    this.verifierLimite(ip);
    const identifiant = dto.identifiant.trim().toLowerCase();

    if (await this.utilisateurs.chercherParIdentifiant(identifiant)) {
      throw new ConflictException({
        code: 'IDENTIFIANT_EXISTANT',
        message: 'Cet identifiant est déjà utilisé.',
      });
    }

    const utilisateur = new UserEntity();
    utilisateur.id = randomUUID();
    utilisateur.nom = dto.nom.trim();
    utilisateur.prenom = dto.prenom.trim();
    utilisateur.identifiant = identifiant;
    utilisateur.empreinteMotDePasse = await this.hasher.hash(dto.motDePasse);
    utilisateur.canal = this.determinerCanal(identifiant);
    utilisateur.role = 'CONDUCTEUR';
    utilisateur.statut = 'EN_ATTENTE';
    utilisateur.emailVerifie = false;
    utilisateur.consentementLocalisation = dto.consentementLocalisation;

    await this.utilisateurs.enregistrer(utilisateur);
    await this.envoyerCode(utilisateur);
    return { canal: utilisateur.canal };
  }

  async connecter(dto: unknown, ip: string) {
    this.validerConnexion(dto);
    const identifiant = dto.identifiant.trim().toLowerCase();
    const cles = [`identifiant:${identifiant}`, `ip:${ip}`];
    const maintenant = Date.now();
    const dureeFenetreMs = 15 * 60 * 1000;
    const fenetre = maintenant - dureeFenetreMs;

    for (const cle of cles) {
      const echecs = (this.echecsConnexion.get(cle) ?? []).filter(
        (date) => date > fenetre,
      );
      this.echecsConnexion.set(cle, echecs);

      if (echecs.length >= 5) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((echecs[0] + dureeFenetreMs - maintenant) / 1000),
        );

        throw new HttpException(
          {
            code: 'TROP_DE_TENTATIVES',
            message: 'Trop de tentatives. Réessayez ultérieurement.',
            retryAfterSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const utilisateur =
      await this.utilisateurs.chercherParIdentifiant(identifiant);
    let motDePasseValide = false;

    if (utilisateur) {
      motDePasseValide = await this.hasher.verify(
        dto.motDePasse,
        utilisateur.empreinteMotDePasse,
      );
    } else {
      await this.hasher.verifyAgainstFakeHash(dto.motDePasse);
    }

    if (!utilisateur || !motDePasseValide) {
      for (const cle of cles) {
        const echecs = this.echecsConnexion.get(cle) ?? [];
        echecs.push(maintenant);
        this.echecsConnexion.set(cle, echecs);
      }

      throw new UnauthorizedException({
        code: 'IDENTIFIANTS_INCORRECTS',
        message: 'Identifiant ou mot de passe incorrect.',
      });
    }

    if (utilisateur.statut === 'EN_ATTENTE') {
      throw new ForbiddenException({
        code: 'COMPTE_NON_VERIFIE',
        message: 'Veuillez vérifier votre compte avant de vous connecter.',
      });
    }

    if (utilisateur.statut === 'SUSPENDU') {
      throw new ForbiddenException({
        code: 'COMPTE_SUSPENDU',
        message: 'Ce compte est suspendu.',
      });
    }

    for (const cle of cles) {
      this.echecsConnexion.delete(cle);
    }

    if (this.estAdministrateur(utilisateur.role)) {
      if (utilisateur.canal !== 'EMAIL') {
        throw new ForbiddenException({
          code: 'SECOND_FACTEUR_INDISPONIBLE',
          message: 'Le second facteur par e-mail est indisponible.',
        });
      }

      const resultat = await this.codes.creerCode(
        identifiant,
        'SECOND_FACTEUR',
      );

      await this.notifications.envoyerCode({
        destinataire: identifiant,
        canal: 'EMAIL',
        code: resultat.code,
        objet: 'SECOND_FACTEUR',
        langue: 'fr',
      });

      return {
        secondFacteurRequis: true,
        canal: 'EMAIL',
      };
    }

    return this.sessions.creerSession(utilisateur, dto.appareil);
  }

  async validerSecondFacteur(dto: unknown) {
    this.validerVerificationSecondFacteur(dto);
    const identifiant = dto.identifiant.trim().toLowerCase();
    const utilisateur =
      await this.utilisateurs.chercherParIdentifiant(identifiant);

    if (!utilisateur || !this.estAdministrateur(utilisateur.role)) {
      throw new BadRequestException({
        code: 'CODE_INVALIDE',
        message: MESSAGE_CODE_INVALIDE,
      });
    }

    if (utilisateur.statut === 'EN_ATTENTE') {
      throw new ForbiddenException({
        code: 'COMPTE_NON_VERIFIE',
        message: 'Veuillez vérifier votre compte avant de vous connecter.',
      });
    }

    if (utilisateur.statut === 'SUSPENDU') {
      throw new ForbiddenException({
        code: 'COMPTE_SUSPENDU',
        message: 'Ce compte est suspendu.',
      });
    }

    if (utilisateur.canal !== 'EMAIL') {
      throw new ForbiddenException({
        code: 'SECOND_FACTEUR_INDISPONIBLE',
        message: 'Le second facteur par e-mail est indisponible.',
      });
    }

    const resultat = await this.codes.verifierCode(
      identifiant,
      'SECOND_FACTEUR',
      dto.code,
    );

    if (resultat === 'EXPIRE') {
      throw new GoneException({
        code: 'CODE_EXPIRE',
        message: 'Le code a expiré. Veuillez vous reconnecter.',
      });
    }

    if (resultat === 'TROP_DE_TENTATIVES') {
      throw new HttpException(
        {
          code: 'TROP_DE_TENTATIVES',
          message: 'Trop de tentatives. Réessayez ultérieurement.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (resultat !== 'VERIFIE') {
      throw new BadRequestException({
        code: 'CODE_INVALIDE',
        message: MESSAGE_CODE_INVALIDE,
      });
    }

    return this.sessions.creerSession(utilisateur, dto.appareil);
  }

  async verifier(dto: unknown) {
    if (
      !this.estObjet(dto) ||
      typeof dto.identifiant !== 'string' ||
      dto.identifiant.length > 254 ||
      typeof dto.code !== 'string' ||
      !/^\d{6}$/.test(dto.code) ||
      typeof dto.appareil !== 'string' ||
      dto.appareil.length < 1 ||
      dto.appareil.length > 128 ||
      Object.keys(dto).some(
        (champ) => !['identifiant', 'code', 'appareil'].includes(champ),
      )
    ) {
      throw new BadRequestException('Données de vérification invalides.');
    }

    const identifiant = dto.identifiant.trim().toLowerCase();
    const utilisateur =
      await this.utilisateurs.chercherParIdentifiant(identifiant);

    if (!utilisateur || utilisateur.statut !== 'EN_ATTENTE') {
      throw new UnauthorizedException(MESSAGE_CODE_INVALIDE);
    }

    const resultat = await this.codes.verifierCode(
      identifiant,
      'VERIFICATION',
      dto.code,
    );

    if (resultat !== 'VERIFIE') {
      throw new UnauthorizedException(MESSAGE_CODE_INVALIDE);
    }

    utilisateur.statut = 'ACTIF';
    utilisateur.emailVerifie = utilisateur.canal === 'EMAIL';
    await this.utilisateurs.enregistrer(utilisateur);

    this.logger.log(`Événement utilisateur.cree : ${utilisateur.id}`);

    return this.sessions.creerSession(utilisateur, dto.appareil);
  }

  async renvoyerCode(dto: unknown) {
    if (
      !this.estObjet(dto) ||
      typeof dto.identifiant !== 'string' ||
      !dto.identifiant.trim() ||
      dto.identifiant.length > 254 ||
      Object.keys(dto).some((champ) => champ !== 'identifiant')
    ) {
      throw new BadRequestException('Identifiant invalide.');
    }

    const utilisateur = await this.utilisateurs.chercherParIdentifiant(
      dto.identifiant.trim().toLowerCase(),
    );

    if (utilisateur && utilisateur.statut === 'EN_ATTENTE') {
      await this.envoyerCode(utilisateur);
    }

    return {
      message: 'Si le compte existe, un nouveau code a été envoyé.',
    };
  }

  async demanderReinitialisation(dto: unknown): Promise<void> {
    this.validerDemandeReinitialisation(dto);
    const identifiant = dto.identifiant.trim().toLowerCase();
    const nombreDemandes = await this.securityStore.incrementRateLimit(
      `reinitialisation:${identifiant}`,
      60 * 60,
    );

    if (nombreDemandes > 3) {
      return;
    }

    const utilisateur =
      await this.utilisateurs.chercherParIdentifiant(identifiant);

    if (!utilisateur) {
      return;
    }

    const resultat = await this.codes.creerCode(
      identifiant,
      'REINITIALISATION',
    );

    try {
      await this.notifications.envoyerCode({
        destinataire: identifiant,
        canal: utilisateur.canal,
        code: resultat.code,
        objet: 'REINITIALISATION',
        langue: 'fr',
      });
    } catch (erreur) {
      const detail =
        erreur instanceof Error ? erreur.message : 'Erreur inconnue';
      this.logger.error(
        "Échec de l'envoi d'un code de réinitialisation.",
        detail,
      );
    }
  }

  async reinitialiserMotDePasse(dto: unknown): Promise<void> {
    this.validerReinitialisationMotDePasse(dto);
    const identifiant = dto.identifiant.trim().toLowerCase();
    const reservation = await this.codes.reserverCode(
      identifiant,
      'REINITIALISATION',
      dto.code,
    );

    if (reservation.resultat !== 'VERIFIE' || !reservation.reservationId) {
      this.gererErreurReservation(reservation.resultat);
    }

    let reservationFinalisee = false;
    try {
      const utilisateur =
        await this.utilisateurs.chercherParIdentifiant(identifiant);

      if (!utilisateur) {
        await this.finaliserReservationSansErreur(
          identifiant,
          reservation.operationId,
          reservation.reservationId,
        );
        reservationFinalisee = true;
        throw new BadRequestException({
          code: 'CODE_INVALIDE',
          message: MESSAGE_CODE_INVALIDE,
        });
      }

      if (
        await this.sessions.operationReinitialisationUtilisee(
          reservation.operationId,
        )
      ) {
        await this.finaliserReservationSansErreur(
          identifiant,
          reservation.operationId,
          reservation.reservationId,
        );
        reservationFinalisee = true;
        throw new BadRequestException({
          code: 'CODE_INVALIDE',
          message: MESSAGE_CODE_INVALIDE,
        });
      }

      const empreinte = await this.hasher.hash(dto.nouveauMotDePasse);
      const termine = await this.sessions.reinitialiserMotDePasse(
        utilisateur.id,
        reservation.operationId,
        empreinte,
      );

      if (!termine) {
        await this.finaliserReservationSansErreur(
          identifiant,
          reservation.operationId,
          reservation.reservationId,
        );
        reservationFinalisee = true;
        throw new BadRequestException({
          code: 'CODE_INVALIDE',
          message: MESSAGE_CODE_INVALIDE,
        });
      }
    } catch (erreur) {
      if (!reservationFinalisee) {
        try {
          await this.codes.libererReservation(
            identifiant,
            'REINITIALISATION',
            reservation.reservationId,
          );
        } catch (erreurLiberation) {
          const detail =
            erreurLiberation instanceof Error
              ? erreurLiberation.message
              : 'Erreur inconnue';
          this.logger.error(
            'Échec de la libération de la réservation OTP après échec du reset.',
            detail,
          );
        }
      }

      throw erreur;
    }

    await this.finaliserReservationSansErreur(
      identifiant,
      reservation.operationId,
      reservation.reservationId,
    );
  }

  private async finaliserReservationSansErreur(
    identifiant: string,
    operationId: string,
    reservationId: string,
  ): Promise<void> {
    try {
      const terminee = await this.codes.finaliserReservation(
        identifiant,
        'REINITIALISATION',
        operationId,
        reservationId,
      );

      if (!terminee) {
        this.logger.warn(
          `La réservation OTP ${operationId} n'a pas été trouvée lors de sa finalisation; l'opération PostgreSQL empêche son rejeu.`,
        );
      }
    } catch (erreur) {
      const detail =
        erreur instanceof Error ? erreur.message : 'Erreur inconnue';
      this.logger.error(
        `Échec de finalisation Redis pour l'opération OTP ${operationId}; le marqueur PostgreSQL empêche son rejeu.`,
        detail,
      );
    }
  }

  private gererErreurReservation(resultat: string): never {
    if (resultat === 'EXPIRE') {
      throw new GoneException({
        code: 'CODE_EXPIRE',
        message: 'Le code a expiré.',
      });
    }

    if (resultat === 'TROP_DE_TENTATIVES') {
      throw new HttpException(
        {
          code: 'TROP_DE_TENTATIVES',
          message: 'Trop de tentatives. Réessayez ultérieurement.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    throw new BadRequestException({
      code: 'CODE_INVALIDE',
      message: MESSAGE_CODE_INVALIDE,
    });
  }

  private validerInscription(dto: unknown): asserts dto is InscriptionDto {
    if (
      !this.estObjet(dto) ||
      typeof dto.nom !== 'string' ||
      dto.nom.trim().length < 2 ||
      dto.nom.trim().length > 60 ||
      typeof dto.prenom !== 'string' ||
      dto.prenom.trim().length < 2 ||
      dto.prenom.trim().length > 60 ||
      typeof dto.identifiant !== 'string' ||
      dto.identifiant.length > 254 ||
      typeof dto.motDePasse !== 'string' ||
      !REGEX_MOT_DE_PASSE.test(dto.motDePasse) ||
      dto.accepteConditions !== true ||
      typeof dto.consentementLocalisation !== 'boolean'
    ) {
      throw new BadRequestException('Données d’inscription invalides.');
    }

    const identifiantValide =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dto.identifiant) ||
      /^\+[1-9]\d{7,14}$/.test(dto.identifiant);

    if (!identifiantValide) {
      throw new BadRequestException('Adresse e-mail ou numéro invalide.');
    }

    const champsAutorises = [
      'nom',
      'prenom',
      'identifiant',
      'motDePasse',
      'accepteConditions',
      'consentementLocalisation',
    ];

    if (Object.keys(dto).some((champ) => !champsAutorises.includes(champ))) {
      throw new BadRequestException('Champ supplémentaire non autorisé.');
    }
  }

  private validerConnexion(dto: unknown): asserts dto is ConnexionDto {
    if (
      !this.estObjet(dto) ||
      typeof dto.identifiant !== 'string' ||
      !dto.identifiant.trim() ||
      dto.identifiant.length > 254 ||
      typeof dto.motDePasse !== 'string' ||
      dto.motDePasse.length < 1 ||
      dto.motDePasse.length > 128 ||
      typeof dto.appareil !== 'string' ||
      dto.appareil.length < 1 ||
      dto.appareil.length > 128 ||
      Object.keys(dto).some(
        (champ) => !['identifiant', 'motDePasse', 'appareil'].includes(champ),
      )
    ) {
      throw new BadRequestException({
        code: 'VALIDATION',
        message: 'Données de connexion invalides.',
      });
    }
  }

  private validerVerificationSecondFacteur(
    dto: unknown,
  ): asserts dto is VerificationSecondFacteurDto {
    if (
      !this.estObjet(dto) ||
      typeof dto.identifiant !== 'string' ||
      !dto.identifiant.trim() ||
      typeof dto.code !== 'string' ||
      !/^\d{6}$/.test(dto.code) ||
      typeof dto.appareil !== 'string' ||
      dto.appareil.length < 1 ||
      dto.appareil.length > 128 ||
      Object.keys(dto).some(
        (champ) => !['identifiant', 'code', 'appareil'].includes(champ),
      )
    ) {
      throw new BadRequestException({
        code: 'VALIDATION',
        message: 'Données de vérification invalides.',
      });
    }
  }

  private validerDemandeReinitialisation(
    dto: unknown,
  ): asserts dto is DemandeReinitialisationDto {
    if (
      !this.estObjet(dto) ||
      typeof dto.identifiant !== 'string' ||
      dto.identifiant.length > 254 ||
      !(
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dto.identifiant) ||
        /^\+[1-9]\d{7,14}$/.test(dto.identifiant)
      ) ||
      Object.keys(dto).some((champ) => champ !== 'identifiant')
    ) {
      throw new BadRequestException({
        code: 'VALIDATION',
        message: 'Identifiant invalide.',
      });
    }
  }

  private validerReinitialisationMotDePasse(
    dto: unknown,
  ): asserts dto is ReinitialisationMotDePasseDto {
    if (
      !this.estObjet(dto) ||
      typeof dto.identifiant !== 'string' ||
      dto.identifiant.length > 254 ||
      !(
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dto.identifiant) ||
        /^\+[1-9]\d{7,14}$/.test(dto.identifiant)
      ) ||
      typeof dto.code !== 'string' ||
      !/^\d{6}$/.test(dto.code) ||
      typeof dto.nouveauMotDePasse !== 'string' ||
      Object.keys(dto).some(
        (champ) =>
          !['identifiant', 'code', 'nouveauMotDePasse'].includes(champ),
      )
    ) {
      throw new BadRequestException({
        code: 'VALIDATION',
        message: 'Données de réinitialisation invalides.',
      });
    }

    if (!REGEX_MOT_DE_PASSE.test(dto.nouveauMotDePasse)) {
      throw new BadRequestException({
        code: 'MOT_DE_PASSE_FAIBLE',
        message:
          'Le mot de passe doit contenir au moins 10 caractères, une majuscule, une minuscule et un chiffre.',
      });
    }
  }

  private determinerCanal(identifiant: string): UserChannel {
    return identifiant.includes('@') ? 'EMAIL' : 'SMS';
  }

  private estAdministrateur(role: UserRole): boolean {
    return role === 'ADMINISTRATEUR' || role === 'SUPER_ADMINISTRATEUR';
  }

  private estObjet(valeur: unknown): valeur is Record<string, unknown> {
    return (
      typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur)
    );
  }

  private async envoyerCode(utilisateur: UserEntity): Promise<void> {
    const resultat = await this.codes.creerCode(
      utilisateur.identifiant,
      'VERIFICATION',
    );

    await this.notifications.envoyerCode({
      destinataire: utilisateur.identifiant,
      canal: utilisateur.canal,
      code: resultat.code,
      objet: 'VERIFICATION',
      langue: 'fr',
    });
  }

  private verifierLimite(ip: string): void {
    const maintenant = Date.now();
    const limite = maintenant - 60 * 60 * 1000;
    const tentatives = (this.inscriptionsParIp.get(ip) ?? []).filter(
      (date) => date > limite,
    );

    if (tentatives.length >= 10) {
      throw new HttpException(
        'Limite de 10 inscriptions par heure atteinte.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    tentatives.push(maintenant);
    this.inscriptionsParIp.set(ip, tentatives);
  }
}
