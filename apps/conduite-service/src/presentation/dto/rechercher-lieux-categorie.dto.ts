import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { USEFUL_PLACE_CATEGORIES } from '../../domain/lieu';
import { OriginCoordinatesDto } from './rechercher-destinations.dto';

export class RechercherLieuxCategorieDto {
  @IsEnum(USEFUL_PLACE_CATEGORIES)
  category!: (typeof USEFUL_PLACE_CATEGORIES)[number];

  @ValidateNested()
  @Type(() => OriginCoordinatesDto)
  origin!: OriginCoordinatesDto;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number;
}
