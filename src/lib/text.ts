import type { Channel } from '../types';

/**
 * Zwei Schreibweisen je Text: „ü" als „u" und „ü" als „ue".
 * So findet „kuche", „kueche" und „Küche" jeweils dasselbe.
 */
const UMLAUT_LANG: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

function falte(text: string, lang: boolean): { text: string; index: number[] } {
  let aus = '';
  const index: number[] = [];
  let pos = 0;
  for (const roh of text) {
    const zeichen = roh.normalize('NFC').toLowerCase();
    const ersatz =
      zeichen === 'ß'
        ? 'ss'
        : ((lang ? UMLAUT_LANG[zeichen] : undefined) ?? zeichen.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    for (let i = 0; i < ersatz.length; i++) index.push(pos);
    aus += ersatz;
    pos += roh.length;
  }
  index.push(pos);
  return { text: aus, index };
}

export function normalisiereText(text: string): string {
  return falte(text.normalize('NFC'), false).text.replace(/\s+/g, ' ').trim();
}

function schluessel(text: string): [string, string] {
  const nfc = text.normalize('NFC');
  return [falte(nfc, false).text, falte(nfc, true).text];
}

const suchCache = new WeakMap<Channel, [string, string]>();

function senderSchluessel(sender: Channel): [string, string] {
  let eintrag = suchCache.get(sender);
  if (!eintrag) {
    eintrag = schluessel(`${sender.name}\n${sender.group}`);
    suchCache.set(sender, eintrag);
  }
  return eintrag;
}

function suchWorte(anfrage: string): [string, string][] {
  return anfrage.trim().split(/\s+/).filter(Boolean).map(schluessel);
}

/** Alle Wörter müssen in Name oder Gruppe vorkommen. Treffer am Namensanfang stehen vorn. */
export function sucheSender(sender: readonly Channel[], anfrage: string): Channel[] {
  const worte = suchWorte(anfrage);
  const erstes = worte[0];
  if (!erstes) return [...sender];
  const vorn: Channel[] = [];
  const rest: Channel[] = [];
  for (const s of sender) {
    const [kurz, lang] = senderSchluessel(s);
    if (!worte.every(([k, l]) => kurz.includes(k) || lang.includes(l))) continue;
    (kurz.startsWith(erstes[0]) || lang.startsWith(erstes[1]) ? vorn : rest).push(s);
  }
  return vorn.concat(rest);
}

export interface Textstueck {
  text: string;
  treffer: boolean;
}

export function markiereTreffer(originalText: string, anfrage: string): Textstueck[] {
  const text = originalText.normalize('NFC');
  const worte = suchWorte(anfrage);
  if (worte.length === 0) return [{ text, treffer: false }];
  const markiert = new Array<boolean>(text.length).fill(false);
  const formen = [falte(text, false), falte(text, true)] as const;
  for (const wort of worte) {
    formen.forEach((form, i) => {
      const nadel = wort[i as 0 | 1];
      for (let p = form.text.indexOf(nadel); p >= 0; p = form.text.indexOf(nadel, p + nadel.length)) {
        const von = form.index[p] ?? 0;
        // Ende des letzten getroffenen Originalzeichens suchen
        const letztes = form.index[p + nadel.length - 1] ?? von;
        let e = p + nadel.length;
        while ((form.index[e] ?? text.length) === letztes && e < form.index.length) e++;
        markiert.fill(true, von, form.index[e] ?? text.length);
      }
    });
  }
  const stuecke: Textstueck[] = [];
  for (let i = 0; i < text.length; i++) {
    const treffer = markiert[i] ?? false;
    const letztes = stuecke[stuecke.length - 1];
    if (letztes && letztes.treffer === treffer) letztes.text += text.charAt(i);
    else stuecke.push({ text: text.charAt(i), treffer });
  }
  return stuecke;
}

const UHR = new Intl.DateTimeFormat('de', { hour: '2-digit', minute: '2-digit' });
export const uhrzeit = (zeit: number): string => UHR.format(zeit);
