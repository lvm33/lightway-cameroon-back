import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class PositionDto {
  @IsNumber({}, { message: 'La latitude doit être un nombre.' })
  @Min(-90, { message: 'La latitude doit être comprise entre -90 et 90.' })
  @Max(90, { message: 'La latitude doit être comprise entre -90 et 90.' })
  lat: number;

  @IsNumber({}, { message: 'La longitude doit être un nombre.' })
  @Min(-180, { message: 'La longitude doit être comprise entre -180 et 180.' })
  @Max(180, { message: 'La longitude doit être comprise entre -180 et 180.' })
  lon: number;
}

export class CalculItineraireDto {
  @IsDefined({ message: "L'origine est requise." })
  @ValidateNested()
  @Type(() => PositionDto)
  origine: PositionDto;

  @IsDefined({ message: 'La destination est requise.' })
  @ValidateNested()
  @Type(() => PositionDto)
  destination: PositionDto;

  @IsOptional()
  @IsNumber({}, { message: 'Le cap doit être un nombre.' })
  @Min(0, { message: 'Le cap doit être compris entre 0 et 359.' })
  @Max(359, { message: 'Le cap doit être compris entre 0 et 359.' })
  cap?: number;

  @IsOptional()
  @IsBoolean({ message: 'alternatives doit être vrai ou faux.' })
  alternatives: boolean = true;

  @IsOptional()
  @IsBoolean({ message: 'eviterPeages doit être vrai ou faux.' })
  eviterPeages: boolean = false;
}
