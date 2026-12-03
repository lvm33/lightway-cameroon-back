import { IsBoolean, IsString, Matches, ValidateIf } from 'class-validator';

const refreshTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export class RefreshSessionDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @Matches(refreshTokenPattern)
  refreshToken?: string;
}

export class LogoutSessionDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @Matches(refreshTokenPattern)
  refreshToken?: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  partout?: boolean;
}
