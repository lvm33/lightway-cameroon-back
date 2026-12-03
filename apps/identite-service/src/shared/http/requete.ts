import type { Request } from 'express';

/** Requête enrichie par le middleware de trace et par JwtAuthGuard. */
export interface RequeteLightway extends Request {
  traceId?: string;
  utilisateur?: { id: string; role: string };
}

export const NOM_COOKIE_REFRESH = 'refresh_token';

/** Valeur d'un cookie, sans dépendance à cookie-parser. */
export function lireCookie(req: Request, nom: string): string | undefined {
  const entete = req.headers.cookie;
  if (!entete) return undefined;
  for (const morceau of entete.split(';')) {
    const [cle, ...reste] = morceau.trim().split('=');
    if (cle === nom) return decodeURIComponent(reste.join('='));
  }
  return undefined;
}

/** Adresse du client (X-Forwarded-For lu par Express grâce à « trust proxy »). */
export function adresseIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'inconnue';
}
