import { CompteLie } from '../../../domain/models/compte-lie';
import { CompteLieEntity } from '../../../database/entities/compte-lie.entity';

export class CompteLieMapper {
  static toDomain(entity: CompteLieEntity): CompteLie {
    return {
      id: entity.id,
      utilisateurId: entity.utilisateurId,
      fournisseur: entity.fournisseur,
      idFournisseur: entity.idFournisseur,
      emailFournisseur: entity.emailFournisseur,
      dateLiaison: entity.dateLiaison,
    };
  }

  static toEntity(compteLie: Partial<CompteLie>): Partial<CompteLieEntity> {
    return { ...compteLie };
  }
}
