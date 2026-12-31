import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { ErreurMetier, type ErreurChamp } from '../erreurs/erreur-metier';

function aplatir(erreurs: ValidationError[], parent = ''): ErreurChamp[] {
  return erreurs.flatMap((e) => {
    const champ = parent ? `${parent}.${e.property}` : e.property;
    const propres = Object.entries(e.constraints ?? {}).map(
      ([regle, message]) => ({
        champ,
        message:
          regle === 'whitelistValidation' ? 'Champ non autorisé.' : message,
      }),
    );
    return [...propres.slice(0, 1), ...aplatir(e.children ?? [], champ)];
  });
}

/**
 * Validation stricte des DTO : propriétés inconnues refusées (additionalProperties: false
 * dans le contrat), erreurs renvoyées avec le code VALIDATION et le détail par champ.
 */
export function creerValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: true,
    exceptionFactory: (erreurs) =>
      new ErreurMetier('VALIDATION', { erreurs: aplatir(erreurs) }),
  });
}
