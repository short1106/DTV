import type { VodItem } from '../../types';
import { hash } from '../url';
import { jahrAusTitel } from './normalisierung';

/** Öffentlich-rechtliche Mediatheken (MediathekViewWeb) – DRM-frei, mittlere Priorität. */
export const MEDIATHEK_PRIO = 60;
export const MEDIATHEK_QUELLE = 'mediathek';
const BASIS = 'https://mediathekviewweb.de/api/query';

/** POST-Anfrage für MediathekViewWeb (erwartet den Body als text/plain). */
export function mediathekAnfrage(suche: string, groesse = 60): { url: string; koerper: string } {
  const begriff = suche.trim() || '!';
  const koerper = JSON.stringify({
    queries: [{ fields: ['title', 'topic'], query: begriff }],
    sortBy: 'timestamp',
    sortOrder: 'desc',
    future: false,
    size: groesse,
  });
  return { url: BASIS, koerper };
}

function alsText(w: unknown): string | null {
  return typeof w === 'string' ? w.trim() || null : typeof w === 'number' && Number.isFinite(w) ? String(w) : null;
}
function alsZahl(w: unknown): number | null {
  const n = typeof w === 'number' ? w : typeof w === 'string' ? Number(w) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Mappt die MediathekViewWeb-Antwort auf VOD-Filme (ein abspielbarer MP4-Stream je Eintrag). */
export function leseMediathek(roh: unknown, quelleName: string): VodItem[] {
  const liste =
    typeof roh === 'object' && roh && 'result' in roh && typeof (roh as { result: unknown }).result === 'object'
      ? ((roh as { result: { results?: unknown } }).result.results ?? [])
      : [];
  if (!Array.isArray(liste)) return [];
  return liste.flatMap((e: unknown) => {
    if (typeof e !== 'object' || !e) return [];
    const r = e as Record<string, unknown>;
    const titel = alsText(r.title);
    const url = alsText(r.url_video_hd) ?? alsText(r.url_video) ?? alsText(r.url_video_low);
    if (!titel || !url) return [];
    const thema = alsText(r.topic);
    const kanal = alsText(r.channel);
    const voll = thema && thema !== titel ? `${thema} – ${titel}` : titel;
    const dauerSek = alsZahl(r.duration);
    return [
      {
        id: hash(`mediathek:${url}`),
        titel: voll,
        originalTitel: null,
        jahr: jahrAusTitel(voll),
        typ: 'film',
        genre: kanal ? [kanal] : [],
        beschreibung: alsText(r.description),
        posterUrl: null,
        laufzeit: dauerSek ? Math.round(dauerSek / 60) : null,
        quelleId: MEDIATHEK_QUELLE,
        quelleName,
        prioritaet: MEDIATHEK_PRIO,
        streamUrl: url,
        tmdbId: null,
        zuletztGesehen: null,
      } satisfies VodItem,
    ];
  });
}
