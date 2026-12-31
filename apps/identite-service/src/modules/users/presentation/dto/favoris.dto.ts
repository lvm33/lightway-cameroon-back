import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type { FavoriLieu } from '../../data-access/entities/favori-lieu.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CoordonneesFavoriDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  latitude!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  longitude!: number;
}

export class AjouterFavoriDto {
  @Transform(trim)
  @IsString()
  @Length(1, 255)
  placeId!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 60)
  customName!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 250)
  name!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 500)
  address!: string;

  @IsDefined({ message: 'Les coordonnées du lieu sont requises.' })
  @ValidateNested()
  @Type(() => CoordonneesFavoriDto)
  coordinates!: CoordonneesFavoriDto;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  category?: string;
}

export class RenommerFavoriDto {
  @Transform(trim)
  @IsString()
  @Length(1, 60)
  customName!: string;
}

export interface FavoriLieuDto {
  id: string;
  placeId: string;
  customName: string;
  name: string;
  address: string;
  coordinates: { latitude: number; longitude: number };
  category: string | null;
  createdAt: string;
}

export function versFavoriLieuDto(favori: FavoriLieu): FavoriLieuDto {
  return {
    id: favori.id,
    placeId: favori.placeId,
    customName: favori.customName,
    name: favori.name,
    address: favori.address,
    coordinates: {
      latitude: favori.latitude,
      longitude: favori.longitude,
    },
    category: favori.category,
    createdAt: favori.creeLe.toISOString(),
  };
}
