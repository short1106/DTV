import type { Channel } from '../types';
import { normalisiereName } from './m3u';

/** [tvg-id, Namen durch | getrennt, Adresse; ~ steht für i.imgur.com] */
export type LogoZeile = readonly [id: string, namen: string, adresse: string];

const ZUSATZ = /\b(u?hd|fhd|sd|4k|8k|hevc|h ?26[45]|raw|1080p?|720p?|576p?|50 ?fps|backup)\b/gi;

/** „DE: RTL HD", „|DE| RTL FHD" und „RTL" meinen denselben Sender. */
export function logoName(name: string): string {
  const ohneLand = name.replace(/^\s*[|[(]?\s*(de|ger|at|ch|uk|fr|it|es|nl|be|pl|tr)\s*[|\])]?\s*[:|\-–]\s*/i, '').replace(/^\s*[|[(]\s*[a-z]{2,3}\s*[|\])]\s*/i, '');
  return normalisiereName(ohneLand.replace(ZUSATZ, ' ')).replace(/[^\p{L}\p{N}+]/gu, '');
}

const kennung = (id: string): string => id.replace(/@.*$/, '').trim().toLowerCase();

/** Sucht nur exakte Treffer: lieber kein Logo als ein falsches. */
export function logoFinder(zeilen: readonly LogoZeile[]): (sender: Pick<Channel, 'name' | 'tvgId'>) => string | null {
  const jeId = new Map<string, string>();
  const jeName = new Map<string, string>();
  const beinamen: (readonly [string, string])[] = [];
  for (const [id, namen, kurz] of zeilen) {
    const adresse = kurz.replace(/^~/, 'https://i.imgur.com/');
    jeId.set(kennung(id), adresse);
    const [name = '', ...weitere] = namen.split('|');
    const n = logoName(name);
    if (n && !jeName.has(n)) jeName.set(n, adresse);
    beinamen.push(...weitere.map((w) => [logoName(w), adresse] as const));
  }
  // Beinamen sind oft frühere Namen, die heute ein anderer Sender trägt: echte Namen gehen vor.
  for (const [n, adresse] of beinamen) if (n && !jeName.has(n)) jeName.set(n, adresse);
  return ({ name, tvgId }) => (tvgId ? jeId.get(kennung(tvgId)) : undefined) ?? jeName.get(logoName(name)) ?? null;
}
