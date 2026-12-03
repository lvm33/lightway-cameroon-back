import {
  NouvelUtilisateur,
  Utilisateur,
} from '../../../domain/models/utilisateur';
import { UtilisateurEntity } from '../../../database/entities/utilisateur.entity';

export class UtilisateurMapper {
  static toDomain(entity: UtilisateurEntity): Utilisateur {
    return {
      id: entity.id,
      nom: entity.nom,
      prenom: entity.prenom,
      email: entity.email,
      telephone: entity.telephone,
      motDePasseHash: entity.motDePasseHash,
      emailVerifie: entity.emailVerifie,
      telephoneVerifie: entity.telephoneVerifie,
      role: entity.role,
      statut: entity.statut,
      langue: entity.langue,
      dateCreation: entity.dateCreation,
      derniereConnexion: entity.derniereConnexion,
    };
  }

  static toEntity(
    utilisateur: NouvelUtilisateur | Utilisateur,
  ): Partial<UtilisateurEntity> {
    return { ...utilisateur };
  }

  static toUpdateEntity(utilisateur: Utilisateur): Partial<UtilisateurEntity> {
    return {
      nom: utilisateur.nom,
      prenom: utilisateur.prenom,
      email: utilisateur.email,
      telephone: utilisateur.telephone,
      motDePasseHash: utilisateur.motDePasseHash,
      emailVerifie: utilisateur.emailVerifie,
      telephoneVerifie: utilisateur.telephoneVerifie,
      role: utilisateur.role,
      statut: utilisateur.statut,
      langue: utilisateur.langue,
      derniereConnexion: utilisateur.derniereConnexion,
    };
  }
}
