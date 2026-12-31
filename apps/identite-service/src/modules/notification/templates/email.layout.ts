import type { LangueNotification } from '../domain/notification.types';

/** Content-ID du symbole joint au message, référencé par la balise <img> du pied. */
export const CID_LOGO = 'symbole@lightway.cm';

export interface ContenuEmail {
  langue: LangueNotification;
  /** Titre affiché en grand en haut du message. */
  titre: string;
  /** Paragraphes d'introduction, en texte brut (échappés ici). */
  paragraphes: string[];
  /** Bouton d'action principal (orange, charte). */
  bouton?: { libelle: string; lien: string };
  /** Phrase avant l'encadré, comme « Ou copiez ce code : ». */
  avantEncadre?: string;
  /** Encadré gris : un code à saisir ou un lien à copier. */
  encadre?: { texte: string; type: 'code' | 'lien' };
  /** Note discrète sous le contenu (validité, message à ignorer). */
  note: string;
}

const POLICE = "Outfit,'Helvetica Neue',Helvetica,Arial,sans-serif";
const POLICE_CODE = "'SFMono-Regular',Menlo,Consolas,'Courier New',monospace";

/** Couleurs de la charte (tokens du front) : texte noir, secondaire gris, orange primaire. */
const COULEURS = {
  texte: '#000000',
  secondaire: '#5f5f5f',
  primaire: '#fa7e02',
  fondEncadre: '#f2f2f2',
  bordure: '#d9d9d9',
} as const;

const PIED = {
  fr: {
    accroche: 'Lightway Cameroon — éclairez la route pour chaque conducteur.',
    automatique:
      'Cet e-mail a été envoyé automatiquement, merci de ne pas y répondre.',
  },
  en: {
    accroche: 'Lightway Cameroon — lighting the road for every driver.',
    automatique: 'This email was sent automatically, please do not reply.',
  },
} as const;

export function echapperHtml(texte: string): string {
  return texte
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function ligne(contenu: string, bas = 24): string {
  return `<tr><td style="padding:0 0 ${bas}px;">${contenu}</td></tr>`;
}

function paragraphe(texte: string): string {
  return ligne(
    `<p style="margin:0;font-size:16px;line-height:24px;color:${COULEURS.texte};">${echapperHtml(texte)}</p>`,
  );
}

function encadre({
  texte,
  type,
}: NonNullable<ContenuEmail['encadre']>): string {
  const style =
    type === 'code'
      ? 'font-size:28px;line-height:36px;font-weight:600;letter-spacing:6px;'
      : 'font-size:14px;line-height:20px;word-break:break-all;';
  return ligne(
    `<div style="padding:16px 20px;border-radius:16px;background:${COULEURS.fondEncadre};font-family:${POLICE_CODE};color:${COULEURS.texte};${style}">${echapperHtml(texte)}</div>`,
  );
}

function bouton({
  libelle,
  lien,
}: NonNullable<ContenuEmail['bouton']>): string {
  return ligne(
    `<a href="${echapperHtml(lien)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:${COULEURS.primaire};color:${COULEURS.texte};font-size:16px;line-height:20px;font-weight:600;text-decoration:none;">${echapperHtml(libelle)}</a>`,
  );
}

/**
 * Gabarit commun des e-mails : colonne blanche de 464 px, grand titre, texte, bouton orange
 * ou encadré gris, note discrète, séparateur puis pied avec le symbole Lightway.
 * Mise en page en tableaux et styles en ligne, seuls compris par tous les clients de messagerie.
 */
export function mettreEnPageEmail(contenu: ContenuEmail): string {
  const pied = PIED[contenu.langue];
  const corps = [
    ligne(
      `<h1 style="margin:0;font-size:36px;line-height:44px;font-weight:700;color:${COULEURS.texte};">${echapperHtml(contenu.titre)}</h1>`,
    ),
    ...contenu.paragraphes.map(paragraphe),
    contenu.bouton ? bouton(contenu.bouton) : '',
    contenu.avantEncadre ? paragraphe(contenu.avantEncadre) : '',
    contenu.encadre ? encadre(contenu.encadre) : '',
    ligne(
      `<p style="margin:0;font-size:14px;line-height:20px;color:${COULEURS.secondaire};">${echapperHtml(contenu.note)}</p>`,
      32,
    ),
    ligne(`<div style="border-top:1px solid ${COULEURS.bordure};"></div>`, 32),
    ligne(
      `<img src="cid:${CID_LOGO}" width="42" height="36" alt="Lightway Cameroon" style="display:block;border:0;">`,
      16,
    ),
    ligne(
      `<p style="margin:0;font-size:14px;line-height:20px;color:${COULEURS.texte};">${echapperHtml(pied.accroche)}</p>`,
      12,
    ),
    ligne(
      `<p style="margin:0;font-size:13px;line-height:18px;color:${COULEURS.secondaire};">${echapperHtml(pied.automatique)}</p>`,
      0,
    ),
  ].join('');

  return `<!DOCTYPE html>
<html lang="${contenu.langue}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${echapperHtml(contenu.titre)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;">
<tr><td align="center" style="padding:48px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:464px;font-family:${POLICE};text-align:left;">
${corps}
</table>
</td></tr>
</table>
</body>
</html>`;
}
