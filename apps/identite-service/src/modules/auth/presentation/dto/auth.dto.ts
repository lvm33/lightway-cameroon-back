import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { estIdentifiantValide } from '../../../../shared/identifiant';
import { type Langue, LANGUES } from '../../../users/business/utilisateur';
import { REGLE_MOT_DE_PASSE } from '../../../../shared/mot-de-passe';

@ValidatorConstraint({ name: 'identifiant' })
class IdentifiantValide implements ValidatorConstraintInterface {
  validate(valeur: unknown): boolean {
    return typeof valeur === 'string' && estIdentifiantValide(valeur);
  }
  defaultMessage(): string {
    return 'Adresse e-mail ou numéro de téléphone invalide.';
  }
}

const sansEspacesAutour = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const MSG_CODE = 'Le code doit comporter 6 chiffres.';
const MSG_APPAREIL =
  "La description de l'appareil est obligatoire (128 caractères au plus).";
const MSG_JETON = 'Jeton de rafraîchissement invalide.';
const REGLE_JETON = /^[A-Za-z0-9_-]{43}$/;
const MSG_LANGUE = 'La langue doit être fr ou en.';

export class InscriptionDto {
  @Transform(sansEspacesAutour)
  @IsString({ message: 'Le nom est obligatoire.' })
  @Length(2, 60, { message: 'Le nom doit comporter de 2 à 60 caractères.' })
  nom!: string;

  @Transform(sansEspacesAutour)
  @IsString({ message: 'Le prénom est obligatoire.' })
  @Length(2, 60, { message: 'Le prénom doit comporter de 2 à 60 caractères.' })
  prenom!: string;

  @Validate(IdentifiantValide)
  identifiant!: string;

  @IsString({ message: 'Le mot de passe est obligatoire.' })
  @Matches(REGLE_MOT_DE_PASSE, {
    message:
      'Le mot de passe doit contenir au moins 10 caractères, une majuscule, une minuscule et un chiffre.',
  })
  motDePasse!: string;

  @Equals(true, {
    message: "Les conditions d'utilisation doivent être acceptées.",
  })
  accepteConditions!: boolean;

  @IsBoolean({
    message: 'Le consentement à la localisation doit être vrai ou faux.',
  })
  consentementLocalisation!: boolean;

  /** Langue des codes et messages envoyés au compte ; français si absente. */
  @IsOptional()
  @IsIn(LANGUES, { message: MSG_LANGUE })
  langue?: Langue;
}

export class VerificationDto {
  @Validate(IdentifiantValide)
  identifiant!: string;

  @IsString({ message: MSG_CODE })
  @Matches(/^\d{6}$/, { message: MSG_CODE })
  code!: string;

  @IsString({ message: MSG_APPAREIL })
  @IsNotEmpty({ message: MSG_APPAREIL })
  @MaxLength(128, { message: MSG_APPAREIL })
  appareil!: string;
}

export class IdentifiantDto {
  @Validate(IdentifiantValide)
  identifiant!: string;
}

export class ConnexionDto {
  @Validate(IdentifiantValide)
  identifiant!: string;

  /** Aucune règle de robustesse à la connexion. */
  @IsString({ message: 'Le mot de passe est obligatoire.' })
  @Length(1, 128, {
    message: 'Le mot de passe est obligatoire (128 caractères au plus).',
  })
  motDePasse!: string;

  @IsString({ message: MSG_APPAREIL })
  @IsNotEmpty({ message: MSG_APPAREIL })
  @MaxLength(128, { message: MSG_APPAREIL })
  appareil!: string;
}

export class GoogleDto {
  @IsString({ message: "L'idToken Google est obligatoire." })
  @IsNotEmpty({ message: "L'idToken Google est obligatoire." })
  @MaxLength(4096, { message: "L'idToken Google est trop long." })
  idToken!: string;

  @IsString({ message: MSG_APPAREIL })
  @IsNotEmpty({ message: MSG_APPAREIL })
  @MaxLength(128, { message: MSG_APPAREIL })
  appareil!: string;

  /** Langue du compte s'il est créé à cette occasion ; ignorée pour un compte existant. */
  @IsOptional()
  @IsIn(LANGUES, { message: MSG_LANGUE })
  langue?: Langue;
}

export class RafraichirDto {
  @IsOptional()
  @IsString({ message: MSG_JETON })
  @Matches(REGLE_JETON, { message: MSG_JETON })
  refreshToken?: string;
}

export class DeconnexionDto {
  @IsOptional()
  @IsString({ message: MSG_JETON })
  @Matches(REGLE_JETON, { message: MSG_JETON })
  refreshToken?: string;

  @IsOptional()
  @IsBoolean({ message: 'partout doit être vrai ou faux.' })
  partout?: boolean;
}

export class ReinitialisationDto {
  @Validate(IdentifiantValide)
  identifiant!: string;

  @IsString({ message: MSG_CODE })
  @Matches(/^\d{6}$/, { message: MSG_CODE })
  code!: string;

  /** La robustesse est vérifiée par le service (code MOT_DE_PASSE_FAIBLE du contrat). */
  @IsString({ message: 'Le nouveau mot de passe est obligatoire.' })
  @MaxLength(128, {
    message: 'Le mot de passe comporte 128 caractères au plus.',
  })
  nouveauMotDePasse!: string;
}
