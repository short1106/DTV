export interface Logofarbe {
  /** Hintergrund, auf dem das Logo gut lesbar ist */
  platte: string;
  /** Das Logo bringt einen eigenen Hintergrund mit und darf die Fläche füllen. */
  deckend: boolean;
  /** Kräftigste Farbe des Logos, null bei Schwarz-Weiß */
  farbe: string | null;
  /** Vergrößerung, die leeren Rand im Bild ausgleicht */
  zoom: number;
}

export const HELLE_PLATTE = '#f6f3fa';
/** Wenn sich die Farben nicht lesen lassen: weiße wie schwarze Logos bleiben darauf sichtbar. */
export const UNKLARE_PLATTE = '#8a74ad';
export const DUNKLE_PLATTE = '#1b1228';

const hex = (r: number, g: number, b: number): string => `#${[r, g, b].map((w) => Math.round(w).toString(16).padStart(2, '0')).join('')}`;
const helligkeit = (r: number, g: number, b: number): number => 0.299 * r + 0.587 * g + 0.114 * b;

/** Wertet RGBA-Pixel eines quadratischen, verkleinerten Logos aus. */
export function werteLogoAus(p: Uint8ClampedArray, seite: number): Logofarbe {
  let [links, rechts, oben, unten] = [seite, -1, seite, -1];
  let sichtbar = 0;
  let hell = 0;
  let dunkel = 0;
  const toene = Array.from({ length: 12 }, () => ({ gewicht: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i < p.length; i += 4) {
    const [r = 0, g = 0, b = 0, a = 0] = p.subarray(i, i + 4);
    if (a < 100) continue;
    sichtbar++;
    const [x, y] = [(i / 4) % seite, Math.floor(i / 4 / seite)];
    links = Math.min(links, x);
    rechts = Math.max(rechts, x);
    oben = Math.min(oben, y);
    unten = Math.max(unten, y);
    const l = helligkeit(r, g, b);
    if (l > 185) hell++;
    else if (l < 100) dunkel++;
    const max = Math.max(r, g, b);
    const spanne = max - Math.min(r, g, b);
    if (spanne < 45) continue;
    const ton = max === r ? ((g - b) / spanne + 6) % 6 : max === g ? (b - r) / spanne + 2 : (r - g) / spanne + 4;
    const fach = toene[Math.floor(ton * 2) % 12];
    if (!fach) continue;
    fach.gewicht += spanne;
    fach.r += r * spanne;
    fach.g += g * spanne;
    fach.b += b * spanne;
  }
  const bester = toene.reduce((x, y) => (y.gewicht > x.gewicht ? y : x));
  const farbe = bester.gewicht > sichtbar * 6 && bester.gewicht > 0 ? hex(bester.r / bester.gewicht, bester.g / bester.gewicht, bester.b / bester.gewicht) : null;

  const ecken = [0, seite - 1, seite * (seite - 1), seite * seite - 1].map((n) => p.subarray(n * 4, n * 4 + 4));
  const deckend = sichtbar > seite * seite * 0.97 && ecken.every((e) => (e[3] ?? 0) > 200);
  if (deckend) {
    const mittel = (k: number): number => ecken.reduce((s, e) => s + (e[k] ?? 0), 0) / 4;
    return { platte: hex(mittel(0), mittel(1), mittel(2)), deckend, farbe, zoom: 1 };
  }
  // Nur bei mittig sitzendem Motiv, sonst würde ein Teil hinausgeschoben.
  const mittig = sichtbar > 0 && Math.abs(links + rechts + 1 - seite) < seite * 0.16 && Math.abs(oben + unten + 1 - seite) < seite * 0.16;
  const zoom = mittig ? Math.min(1.9, Math.max(1, seite / Math.max(rechts - links + 1, unten - oben + 1))) : 1;
  return { platte: hell > dunkel && hell > sichtbar * 0.2 ? DUNKLE_PLATTE : HELLE_PLATTE, deckend, farbe, zoom };
}
