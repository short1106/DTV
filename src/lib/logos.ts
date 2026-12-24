import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { Channel } from '../types';
import { type Logofarbe, werteLogoAus } from './logofarbe';
import type { LogoZeile } from './logodaten';

export interface LogoStand {
  adresse: string;
  /** Mit CORS geladen darf die App die Farben lesen. Lehnt der Server das ab, lädt sie ohne. */
  cors: boolean;
  fertig: boolean;
  farbe: Logofarbe | null;
}

type Quelle = Pick<Channel, 'name' | 'tvgId' | 'logo'>;

/** null: für diesen Sender gibt es kein ladbares Logo */
const staende = new Map<string, LogoStand | null>();
const gesucht = new Set<string>();
const hoerer = new Set<() => void>();
const schluessel = (s: Quelle): string => `${s.logo ?? ''}|${s.tvgId ?? ''}|${s.name}`;

function setze(k: string, stand: LogoStand | null): void {
  staende.set(k, stand);
  for (const fn of hoerer) fn();
}

let finder: Promise<(s: Quelle) => string | null> | null = null;
const ladeFinder = (): Promise<(s: Quelle) => string | null> =>
  (finder ??= Promise.all([import('./logodaten'), import('../daten/senderlogos.json')]).then(([m, d]) => m.logoFinder(d.default as unknown as LogoZeile[])));

/** Ersatz aus der mitgelieferten Datenbank, wenn die Playlist kein brauchbares Logo nennt */
async function sucheErsatz(s: Quelle): Promise<void> {
  const k = schluessel(s);
  if (gesucht.has(k)) return setze(k, null);
  gesucht.add(k);
  const adresse = await ladeFinder().then(
    (finde) => finde(s),
    () => null,
  );
  setze(k, adresse && adresse !== s.logo ? { adresse, cors: true, fertig: false, farbe: null } : null);
}

function beginne(s: Quelle): void {
  const k = schluessel(s);
  if (staende.has(k)) return;
  if (s.logo) setze(k, { adresse: s.logo, cors: true, fertig: false, farbe: null });
  else if (!gesucht.has(k)) void sucheErsatz(s);
}

const SEITE = 32;
let leinwand: CanvasRenderingContext2D | null = null;

function lies(bild: HTMLImageElement): Logofarbe | null {
  const { naturalWidth: b, naturalHeight: h } = bild;
  if (!b || !h) return null;
  if (!leinwand) {
    const c = document.createElement('canvas');
    c.width = c.height = SEITE;
    leinwand = c.getContext('2d', { willReadFrequently: true });
  }
  if (!leinwand) return null;
  try {
    leinwand.clearRect(0, 0, SEITE, SEITE);
    leinwand.drawImage(bild, 0, 0, SEITE, SEITE);
    return werteLogoAus(leinwand.getImageData(0, 0, SEITE, SEITE).data, SEITE);
  } catch {
    return null;
  }
}

export function useLogo(sender: Channel): { stand: LogoStand | null; geladen: (bild: HTMLImageElement) => void; fehler: () => void } {
  const k = schluessel(sender);
  const stand = useSyncExternalStore(
    (fn) => {
      hoerer.add(fn);
      return () => hoerer.delete(fn);
    },
    () => staende.get(k) ?? null,
  );
  useEffect(() => beginne(sender), [k, sender]);
  const geladen = useCallback(
    (bild: HTMLImageElement) => {
      const s = staende.get(k);
      if (s && !s.fertig) setze(k, { ...s, fertig: true, farbe: s.cors ? lies(bild) : null });
    },
    [k],
  );
  const fehler = useCallback(() => {
    const s = staende.get(k);
    if (!s) return;
    if (s.cors) setze(k, { ...s, cors: false });
    else void sucheErsatz(sender);
  }, [k, sender]);
  return { stand, geladen, fehler };
}
