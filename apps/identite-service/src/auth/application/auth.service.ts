import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { createSign, randomBytes, randomUUID } from 'node:crypto';
import { CodeService } from '../../verification/application/code.service';
import { NotificationService } from '../../notifications/application/notification.service';
import { PasswordHasherService } from '../../password/password-hasher.service';

interface Utilisateur {
  id: string;
  nom: string;
  prenom: string;
  identifiant: string;
  empreinteMotDePasse: string;
  canal: 'EMAIL' | 'SMS';
  role: 'CONDUCTEUR';
  statut: 'EN_ATTENTE' | 'ACTIF';
  emailVerifie: boolean;
  consentementLocalisation: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly utilisateurs = new Map<string, Utilisateur>();
  private readonly inscriptionsParIp = new Map<string, number[]>();

  constructor(
    private readonly codes: CodeService,
    private readonly notifications: NotificationService,
    private readonly hasher: PasswordHasherService,
  ) {}

  async inscrire(dto: any, ip: string) {
    this.validerInscription(dto);
    this.verifierLimite(ip);
    const identifiant = dto.identifiant.trim().toLowerCase();

    if (this.utilisateurs.has(identifiant)) {
      throw new ConflictException({
        code: 'IDENTIFIANT_EXISTANT',
        message: 'Cet identifiant est déjà utilisé.',
      });
    }

    const canal = identifiant.includes('@') ? 'EMAIL' : 'SMS';
    const utilisateur: Utilisateur = {
      id: randomUUID(),
      nom: dto.nom.trim(),
      prenom: dto.prenom.trim(),
      identifiant,
      empreinteMotDePasse: await this.hasher.hash(dto.motDePasse),
      canal,
      role: 'CONDUCTEUR',
      statut: 'EN_ATTENTE',
      emailVerifie: false,
      consentementLocalisation: dto.consentementLocalisation,
    };

    this.utilisateurs.set(identifiant, utilisateur);
    await this.envoyerCode(utilisateur);
    return { canal };
  }

  async verifier(dto: any) {
    if (
      !dto ||
      typeof dto.identifiant !== 'string' ||
      typeof dto.code !== 'string' ||
      !/^\d{6}$/.test(dto.code) ||
      typeof dto.appareil !== 'string' ||
      dto.appareil.length < 1 ||
      dto.appareil.length > 128
    ) {
      throw new BadRequestException('Données de vérification invalides.');
    }

    const identifiant = dto.identifiant.trim().toLowerCase();
    const utilisateur = this.utilisateurs.get(identifiant);

    if (!utilisateur || utilisateur.statut !== 'EN_ATTENTE') {
      throw new UnauthorizedException('Code invalide ou expiré.');
    }

    const resultat = await this.codes.verifierCode(
      identifiant,
      'VERIFICATION',
      dto.code,
    );

    if (resultat !== 'VERIFIE') {
      throw new UnauthorizedException('Code invalide ou expiré.');
    }

    const clePrivee = process.env.JWT_PRIVATE_KEY?.replace(/\\n/g, '\n');
    if (!clePrivee) {
      throw new Error('JWT_PRIVATE_KEY est absente de la configuration.');
    }

    utilisateur.statut = 'ACTIF';
    utilisateur.emailVerifie = utilisateur.canal === 'EMAIL';

    this.logger.log(`Événement utilisateur.cree : ${utilisateur.id}`);

    const maintenant = Math.floor(Date.now() / 1000);
    const entete = Buffer.from(
      JSON.stringify({ alg: 'RS256', typ: 'JWT' }),
    ).toString('base64url');
    const contenu = Buffer.from(
      JSON.stringify({
        sub: utilisateur.id,
        role: utilisateur.role,
        iat: maintenant,
        exp: maintenant + 900,
      }),
    ).toString('base64url');
    const donnees = `${entete}.${contenu}`;
    const signature = createSign('RSA-SHA256')
      .update(donnees)
      .sign(clePrivee, 'base64url');

    return {
      accessToken: `${donnees}.${signature}`,
      tokenType: 'Bearer',
      expiresIn: 900,
      utilisateur: {
        id: utilisateur.id,
        nom: utilisateur.nom,
        prenom: utilisateur.prenom,
        role: utilisateur.role,
        emailVerifie: utilisateur.emailVerifie,
      },
      refreshToken: randomBytes(32).toString('base64url'),
    };
  }

  async renvoyerCode(dto: any) {
    if (!dto || typeof dto.identifiant !== 'string' || !dto.identifiant.trim()) {
      throw new BadRequestException('Identifiant invalide.');
    }

    const utilisateur = this.utilisateurs.get(
      dto.identifiant.trim().toLowerCase(),
    );

    if (utilisateur && utilisateur.statut === 'EN_ATTENTE') {
      await this.envoyerCode(utilisateur);
    }

    return {
      message: 'Si le compte existe, un nouveau code a été envoyé.',
    };
  }

  private async envoyerCode(utilisateur: Utilisateur) {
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

  private validerInscription(dto: any) {
    if (
      !dto ||
      typeof dto.nom !== 'string' ||
      dto.nom.trim().length < 2 ||
      dto.nom.trim().length > 60 ||
      typeof dto.prenom !== 'string' ||
      dto.prenom.trim().length < 2 ||
      dto.prenom.trim().length > 60 ||
      typeof dto.identifiant !== 'string' ||
      dto.identifiant.length > 254 ||
      typeof dto.motDePasse !== 'string' ||
      !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,128}$/.test(dto.motDePasse) ||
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

  private verifierLimite(ip: string) {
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
