import type { Channel, Programm } from '../types';

const HALBE_STUNDE = 1_800_000;

export interface Block {
  programm: Programm;
  /** Lage im Zeitfenster in Prozent */
  links: number;
  breite: number;
  laeuft: boolean;
}

/** Beginn der laufenden halben Stunde */
export const fensterStart = (zeit: number): number => Math.floor(zeit / HALBE_STUNDE) * HALBE_STUNDE;

export const zeitmarken = (von: number, anzahl: number): number[] => Array.from({ length: anzahl }, (_, i) => von + i * HALBE_STUNDE);

export function bloecke(programme: readonly Programm[], von: number, bis: number, zeit: number): Block[] {
  const liste: Block[] = [];
  let frei = von;
  for (const programm of programme) {
    // Manche Listen enthalten doppelte oder überlappende Einträge: der frühere gewinnt.
    const a = Math.max(programm.start, frei);
    const b = Math.min(programm.ende, bis);
    if (b <= a) continue;
    frei = b;
    liste.push({
      programm,
      links: ((a - von) / (bis - von)) * 100,
      breite: ((b - a) / (bis - von)) * 100,
      laeuft: programm.start <= zeit && zeit < programm.ende,
    });
  }
  return liste;
}

export const fortschritt = (p: Programm, zeit: number): number =>
  p.ende > p.start ? Math.min(100, Math.max(0, ((zeit - p.start) / (p.ende - p.start)) * 100)) : 0;

/** Sender, durch die der Player schaltet: Favoriten, sonst die Gruppe des laufenden Senders. */
export function zappListe(aktuell: Channel, favoriten: readonly Channel[], alle: readonly Channel[]): Channel[] {
  if (favoriten.length > 1 && favoriten.some((s) => s.id === aktuell.id)) return [...favoriten];
  const gruppe = alle.filter((s) => s.id === aktuell.id || (s.group === aktuell.group && s.status !== 'tot'));
  return gruppe.some((s) => s.id === aktuell.id) ? gruppe : [aktuell, ...gruppe];
}

/** Nachbar im Ring, `schritt` darf negativ sein */
export function nachbar(liste: readonly Channel[], id: string, schritt: number): Channel | null {
  const i = liste.findIndex((s) => s.id === id);
  if (i < 0 || liste.length < 2) return null;
  return liste[(((i + schritt) % liste.length) + liste.length) % liste.length] ?? null;
}
