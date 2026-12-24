import type { Badge, Channel } from '../types';
import { normalisiereText } from './text';
import { embedInfo, hash, hostVon, loeseUrlAuf, normalisiereUrl } from './url';

export interface ParseErgebnis {
  sender: Channel[];
  duplikate: number;
  /** Einträge ohne öffentlichen Stream oder mit unbrauchbarer Adresse */
  uebersprungen: number;
}

interface Kopf {
  name: string;
  attribute: Map<string, string>;
}

const MARKER: [RegExp, Badge][] = [
  [/Ⓢ/g, 'abo'],
  [/Ⓖ|\[geo-?blocked\]/gi, 'geo'],
  [/Ⓨ/g, 'youtube'],
  [/Ⓣ/g, 'twitch'],
];

function parseExtinf(zeile: string): Kopf {
  const inhalt = zeile.replace(/^#EXTINF\s*:?\s*/i, '');
  // Der Name beginnt nach dem ersten Komma außerhalb von Anführungszeichen.
  let inZitat = false;
  let komma = -1;
  for (let i = 0; i < inhalt.length; i++) {
    const c = inhalt[i];
    if (c === '"') inZitat = !inZitat;
    else if (c === ',' && !inZitat) {
      komma = i;
      break;
    }
  }
  // Ungerade Zahl an Anführungszeichen: letztes Komma nehmen.
  if (komma < 0) komma = inhalt.lastIndexOf(',');
  const kopf = komma < 0 ? inhalt : inhalt.slice(0, komma);
  const attribute = new Map<string, string>();
  for (const t of kopf.matchAll(/([\w-]+)=(?:"([^"]*)"?|([^\s",]+))/g)) {
    attribute.set((t[1] ?? '').toLowerCase(), (t[2] ?? t[3] ?? '').trim());
  }
  return { name: komma < 0 ? '' : inhalt.slice(komma + 1).trim(), attribute };
}

export function trenneBadges(roh: string): { name: string; badges: Badge[] } {
  let name = roh;
  const badges: Badge[] = [];
  for (const [muster, badge] of MARKER) {
    const ohne = name.replace(muster, ' ');
    if (ohne !== name) badges.push(badge);
    name = ohne;
  }
  return { name: name.replace(/\s+/g, ' ').trim(), badges };
}

/** Name ohne Auflösung, Klammerzusätze und Marker, damit „ZDF (720p)" und „zdf" gleich zählen. */
export function normalisiereName(name: string): string {
  const ohneZusatz = trenneBadges(name)
    .name.replace(/\[[^\]]*\]/g, ' ')
    .replace(/\(\s*\d{3,4}[pi]\s*\)/gi, ' ');
  return normalisiereText(ohneZusatz) || normalisiereText(name);
}

export function senderId(name: string, url: string): string {
  return hash(`${normalisiereName(name)}|${hash(normalisiereUrl(url))}`);
}

export function dedupliziere(sender: readonly Channel[]): Channel[] {
  const gesehen = new Set<string>();
  return sender.filter((s) => !gesehen.has(s.id) && gesehen.add(s.id));
}

export function parseM3u(text: string, quelleId: string, basisUrl?: string | null): ParseErgebnis {
  // Ein einzelner HLS-Stream ist keine Senderliste.
  if (/^#EXT-X-(TARGETDURATION|STREAM-INF)/m.test(text)) return { sender: [], duplikate: 0, uebersprungen: 0 };

  const alle: Channel[] = [];
  let uebersprungen = 0;
  let kopf: Kopf | null = null;
  let extGruppe = '';

  for (const rohZeile of text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)) {
    const zeile = rohZeile.trim();
    if (!zeile) continue;
    if (/^#EXTINF/i.test(zeile)) {
      if (kopf) uebersprungen++;
      kopf = parseExtinf(zeile);
      continue;
    }
    if (/^#EXTGRP:/i.test(zeile)) {
      extGruppe = zeile.slice(8).trim();
      continue;
    }
    if (zeile.startsWith('#')) continue;

    const aktuell: Kopf | null = kopf;
    kopf = null;
    const gruppe = extGruppe;
    extGruppe = '';
    // „|User-Agent=…" ist eine Kodi-Erweiterung und gehört nicht zur Adresse.
    const adresse = zeile.startsWith('[') ? null : loeseUrlAuf(zeile.replace(/\|[\w-]+=.*$/, ''), aktuell ? basisUrl : null);
    if (!adresse) {
      uebersprungen++;
      continue;
    }
    const attr = (name: string): string | null => aktuell?.attribute.get(name) || null;
    const { name, badges } = trenneBadges(aktuell?.name || attr('tvg-name') || hostVon(adresse));
    const anzeigeName = name || hostVon(adresse);
    const dienst = embedInfo(adresse)?.dienst;
    if (dienst === 'YouTube' && !badges.includes('youtube')) badges.push('youtube');
    if (dienst === 'Twitch' && !badges.includes('twitch')) badges.push('twitch');
    const logo = attr('tvg-logo');
    alle.push({
      id: senderId(anzeigeName, adresse),
      name: anzeigeName,
      url: adresse,
      logo: logo && /^(https?:|data:image\/)/i.test(logo) ? logo : null,
      group: attr('group-title') || gruppe || 'Ohne Gruppe',
      tvgId: attr('tvg-id'),
      quelleId,
      status: 'unbekannt',
      zuletztGeprueft: null,
      badges,
      nummer: attr('tvg-chno'),
      land: attr('tvg-country'),
    });
  }
  if (kopf) uebersprungen++;
  const sender = dedupliziere(alle);
  return { sender, duplikate: alle.length - sender.length, uebersprungen };
}

/** iptv-org verbindet mehrere Gruppen mit Semikolon. */
export function gruppenVon(sender: Channel): string[] {
  const teile = sender.group.split(';').map((g) => g.trim()).filter(Boolean);
  return teile.length ? teile : ['Ohne Gruppe'];
}
