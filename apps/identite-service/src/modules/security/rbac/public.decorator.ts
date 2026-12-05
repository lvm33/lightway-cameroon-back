import { SetMetadata } from '@nestjs/common';

export const CLE_PUBLIC = 'lightway:public';

/** Route accessible sans jeton d'accès (A8). */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(CLE_PUBLIC, true);
