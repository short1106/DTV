import type { VodItem } from '../../types';
import { hash } from '../url';

/** Internet Archive: gemeinfreie Filme – niedrigere Priorität als eigene Quellen. */
export const ARCHIVE_PRIO = 40;
export const ARCHIVE_QUELLE = 'archive';

const BASIS = 'https://archive.org';

/** Suchadresse (advancedsearch.php). Ohne Suchbegriff die Sammlung „feature_films". */
export function archiveSucheUrl(suche: string, zeilen = 60): string {
  const begriff = suche.trim();
  const q = begriff
    ? `(${escapeLucene(begriff)}) AND mediatype:(movies)`
    : 'collection:(feature_films) AND mediatype:(movies)';
  const p = new URLSearchParams({ q, rows: String(zeilen), page: '1', output: 'json', sort: 'downloads desc' });
  for (const feld of ['identifier', 'title', 'year', 'description', 'subject']) p.append('fl[]', feld);
  return `${BASIS}/advancedsearch.php?${p.toString()}`;
}

function escapeLucene(s: string): string {
  return s.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').trim();
}

export const archivePoster = (identifier: string): string => `${BASIS}/services/img/${encodeURIComponent(identifier)}`;
export const archiveMetadatenUrl = (identifier: string): string => `${BASIS}/metadata/${encodeURIComponent(identifier)}`;

function alsText(w: unknown): string | null {
  if (typeof w === 'string') return w.trim() || null;
  if (Array.isArray(w)) return alsText(w[0]);
  if (typeof w === 'number' && Number.isFinite(w)) return String(w);
  return null;
}
function alsListe(w: unknown): string[] {
  if (Array.isArray(w)) return w.flatMap((e) => (typeof e === 'string' ? [e.trim()] : [])).filter(Boolean);
  const t = alsText(w);
  return t ? [t] : [];
}

/** Mappt die Suchantwort auf VOD-Einträge. Die MP4-Adresse wird erst beim Abspielen aufgelöst. */
export function leseArchive(roh: unknown, quelleName: string): VodItem[] {
  const docs =
    typeof roh === 'object' && roh && 'response' in roh && typeof (roh as { response: unknown }).response === 'object'
      ? ((roh as { response: { docs?: unknown } }).response.docs ?? [])
      : [];
  if (!Array.isArray(docs)) return [];
  return docs.flatMap((d: unknown) => {
    if (typeof d !== 'object' || !d) return [];
    const doc = d as Record<string, unknown>;
    const identifier = alsText(doc.identifier);
    const titel = alsText(doc.title);
    if (!identifier || !titel) return [];
    const jahrZahl = Number(alsText(doc.year));
    return [
      {
        id: hash(`archive:${identifier}`),
        titel,
        originalTitel: null,
        jahr: Number.isFinite(jahrZahl) && jahrZahl > 1870 ? jahrZahl : null,
        typ: 'film',
        genre: alsListe(doc.subject).slice(0, 4),
        beschreibung: alsText(doc.description),
        posterUrl: archivePoster(identifier),
        laufzeit: null,
        quelleId: ARCHIVE_QUELLE,
        quelleName,
        prioritaet: ARCHIVE_PRIO,
        streamUrl: null,
        tmdbId: null,
        zuletztGesehen: null,
        extern: { dienst: ARCHIVE_QUELLE, url: identifier },
      } satisfies VodItem,
    ];
  });
}

/** Wählt aus den Metadaten eine abspielbare MP4-Datei und baut die Download-Adresse. */
export function waehleMp4(roh: unknown, identifier: string): string | null {
  if (typeof roh !== 'object' || !roh || !('files' in roh)) return null;
  const dateien = (roh as { files: unknown }).files;
  if (!Array.isArray(dateien)) return null;
  // h.264-MP4 bevorzugen; „512kb"/„256kb" sind kleine, gut abspielbare Fassungen.
  const kandidaten = dateien
    .filter((f): f is Record<string, unknown> => typeof f === 'object' && f !== null)
    .map((f) => alsText(f.name))
    .filter((n): n is string => !!n && /\.mp4$/i.test(n));
  const bevorzugt = kandidaten.find((n) => /512kb|h\.?264|_512/i.test(n)) ?? kandidaten[0];
  if (!bevorzugt) return null;
  return `${BASIS}/download/${encodeURIComponent(identifier)}/${bevorzugt.split('/').map(encodeURIComponent).join('/')}`;
}
