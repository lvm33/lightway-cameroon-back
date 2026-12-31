import type { OsrmConfig } from '../../modules/cartographie/data-access/osrm.adapter';

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
}

export interface AppConfig {
  redis: RedisConfig;
  osrm: OsrmConfig;
}
