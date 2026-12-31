import { IsBoolean } from 'class-validator';

export class ModifierConsentementLocalisationDto {
  @IsBoolean({
    message: 'Le consentement à la localisation doit être vrai ou faux.',
  })
  consentementLocalisation!: boolean;
}
