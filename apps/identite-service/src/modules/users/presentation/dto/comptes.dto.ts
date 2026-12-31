import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { REGLE_MOT_DE_PASSE } from '../../../../shared/mot-de-passe';
import type { RoleAdministration } from '../../business/gestion-comptes.service';
import {
  type Langue,
  LANGUES,
  type Role,
  ROLES,
  type StatutCompte,
  STATUTS,
} from '../../business/utilisateur';
import type { Utilisateur } from '../../data-access/entities/utilisateur.entity';

const sansEspacesAutour = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const ROLES_ADMIN = ['ADMINISTRATEUR', 'SUPER_ADMINISTRATEUR'] as const;
const MSG_ROLE_ADMIN =
  'Le rôle doit être ADMINISTRATEUR ou SUPER_ADMINISTRATEUR.';
const MSG_NOM = 'Le nom doit comporter de 2 à 60 caractères.';
const MSG_PRENOM = 'Le prénom doit comporter de 2 à 60 caractères.';
const MSG_LANGUE = 'La langue doit être fr ou en.';

export class ListeUtilisateursQuery {
  @IsOptional()
  @IsIn(ROLES, { message: 'Rôle inconnu.' })
  role?: Role;

  @IsOptional()
  @IsIn(STATUTS, { message: 'Statut inconnu.' })
  statut?: StatutCompte;

  @IsOptional()
  @Transform(sansEspacesAutour)
  @IsString({ message: 'La recherche doit être un texte.' })
  @MaxLength(100, { message: 'La recherche comporte 100 caractères au plus.' })
  recherche?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La page doit être un entier.' })
  @Min(1, { message: 'La page commence à 1.' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La taille doit être un entier.' })
  @Min(1, { message: 'La taille est comprise entre 1 et 100.' })
  @Max(100, { message: 'La taille est comprise entre 1 et 100.' })
  taille?: number;
}

export class CreationAdministrateurDto {
  @Transform(sansEspacesAutour)
  @IsString({ message: MSG_NOM })
  @Length(2, 60, { message: MSG_NOM })
  nom!: string;

  @Transform(sansEspacesAutour)
  @IsString({ message: MSG_PRENOM })
  @Length(2, 60, { message: MSG_PRENOM })
  prenom!: string;

  @Transform(sansEspacesAutour)
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  @MaxLength(254, { message: 'Adresse e-mail invalide.' })
  email!: string;

  @IsIn(ROLES_ADMIN, { message: MSG_ROLE_ADMIN })
  role!: RoleAdministration;

  @IsOptional()
  @IsIn(LANGUES, { message: MSG_LANGUE })
  langue?: Langue;
}

export class ModificationUtilisateurDto {
  @IsOptional()
  @Transform(sansEspacesAutour)
  @IsString({ message: MSG_NOM })
  @Length(2, 60, { message: MSG_NOM })
  nom?: string;

  @IsOptional()
  @Transform(sansEspacesAutour)
  @IsString({ message: MSG_PRENOM })
  @Length(2, 60, { message: MSG_PRENOM })
  prenom?: string;

  @IsOptional()
  @IsIn(ROLES_ADMIN, { message: MSG_ROLE_ADMIN })
  role?: RoleAdministration;

  @IsOptional()
  @IsIn(LANGUES, { message: MSG_LANGUE })
  langue?: Langue;
}

export class SuspensionDto {
  @Transform(sansEspacesAutour)
  @IsString({ message: 'Le motif est obligatoire.' })
  @Length(3, 500, { message: 'Le motif comporte de 3 à 500 caractères.' })
  motif!: string;
}

export class AcceptationInvitationDto {
  @IsString({ message: "Le lien d'activation est invalide." })
  @Matches(/^[A-Za-z0-9_-]{43}$/, {
    message: "Le lien d'activation est invalide.",
  })
  jeton!: string;

  @IsString({ message: 'Le mot de passe est obligatoire.' })
  @Matches(REGLE_MOT_DE_PASSE, {
    message:
      'Le mot de passe doit contenir au moins 10 caractères, une majuscule, une minuscule et un chiffre.',
  })
  motDePasse!: string;
}

/** Fiche d'un compte vue par l'administration (sans aucun secret). */
export interface UtilisateurAdminDto {
  id: string;
  nom: string;
  prenom: string;
  email: string | null;
  telephone: string | null;
  role: Role;
  statut: StatutCompte;
  langue: Langue;
  emailVerifie: boolean;
  telephoneVerifie: boolean;
  derniereConnexion: string | null;
  creeLe: string;
  modifieLe: string;
}

export function versUtilisateurAdmin(u: Utilisateur): UtilisateurAdminDto {
  return {
    id: u.id,
    nom: u.nom,
    prenom: u.prenom,
    email: u.email,
    telephone: u.telephone,
    role: u.role,
    statut: u.statut,
    langue: u.langue,
    emailVerifie: u.emailVerifie,
    telephoneVerifie: u.telephoneVerifie,
    derniereConnexion: u.derniereConnexion?.toISOString() ?? null,
    creeLe: u.creeLe.toISOString(),
    modifieLe: u.modifieLe.toISOString(),
  };
}
