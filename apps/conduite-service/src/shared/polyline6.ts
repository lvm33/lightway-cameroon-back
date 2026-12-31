/** Nombre de points d'une polyline encodée (chaque coordonnée finit par un octet sans bit de suite). */
export function estPolylineValide(texte: string): boolean {
  let nombres = 0;
  for (let i = 0; i < texte.length; i++) {
    const octet = texte.charCodeAt(i) - 63;
    if (octet < 0 || octet > 63) return false;
    if (octet < 0x20) nombres++;
  }
  // Au moins deux points, et rien de tronqué.
  return nombres >= 4 && nombres % 2 === 0;
}
