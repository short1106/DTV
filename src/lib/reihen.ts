import type { Channel, Programm } from '../types';
import { epgSchluessel } from './epg';
import { gruppenVon } from './m3u';

/** Themen, die auf der Startseite vorn stehen; danach zählt die Größe. */
const VORN = [/news|nachricht/i, /sport/i, /film|movie|kino/i, /doku|document/i, /serie/i, /music|musik/i, /kids|kinder/i];
const NICHTSSAGEND = /^(undefined|general|allgemein|ohne gruppe|sonstige|other|uncategorized|alle?)$/i;

/** Die besten Gruppen mit je höchstens `breite` erreichbaren Sendern, jeder Sender nur einmal */
export function themenreihen(alle: readonly Channel[], reihen = 6, breite = 16): [string, Channel[]][] {
  const jeGruppe = new Map<string, Channel[]>();
  for (const s of alle) {
    if (s.status === 'tot') continue;
    for (const g of gruppenVon(s)) {
      if (NICHTSSAGEND.test(g)) continue;
      const liste = jeGruppe.get(g);
      if (liste) liste.push(s);
      else jeGruppe.set(g, [s]);
    }
  }
  const rang = (g: string): number => {
    const i = VORN.findIndex((m) => m.test(g));
    return i < 0 ? VORN.length : i;
  };
  const vergeben = new Set<string>();
  const ergebnis: [string, Channel[]][] = [];
  for (const [name, liste] of [...jeGruppe].sort((a, b) => rang(a[0]) - rang(b[0]) || b[1].length - a[1].length)) {
    if (ergebnis.length >= reihen) break;
    const frei = liste.filter((s) => !vergeben.has(s.id)).slice(0, breite);
    if (frei.length < 3) continue;
    for (const s of frei) vergeben.add(s.id);
    ergebnis.push([name, frei]);
  }
  return ergebnis;
}

export function laufendes(sender: readonly Channel[], epg: ReadonlyMap<string, readonly Programm[]>, zeit: number, hoechstens: number): { sender: Channel; sendung: Programm }[] {
  const reihe = new Map<string, { sender: Channel; sendung: Programm }>();
  if (!epg.size) return [];
  for (const s of sender) {
    if (reihe.size >= hoechstens) break;
    if (!s.tvgId || s.status === 'tot' || reihe.has(s.id)) continue;
    const sendung = epg.get(epgSchluessel(s.tvgId))?.find((p) => p.start <= zeit && zeit < p.ende);
    if (sendung) reihe.set(s.id, { sender: s, sendung });
  }
  return [...reihe.values()];
}
