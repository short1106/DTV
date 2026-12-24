import type { VodFolge, VodItem, VodStaffel } from '../../types';
import { hash } from '../url';
import { normalisiereHost, playerApiUrl, type XtreamLogin } from '../xtream';
import { jahrAusTitel } from './normalisierung';

/** Xtream-VOD ist der eigene bezahlte Zugang – höchste Priorität beim Zusammenführen. */
export const XTREAM_PRIO = 100;

/* ---------- Adressen ---------- */

export const vodKategorienUrl = (l: XtreamLogin): string => playerApiUrl(l, 'get_vod_categories');
export const vodStreamsUrl = (l: XtreamLogin): string => playerApiUrl(l, 'get_vod_streams');
export const serienKategorienUrl = (l: XtreamLogin): string => playerApiUrl(l, 'get_series_categories');
export const serienUrl = (l: XtreamLogin): string => playerApiUrl(l, 'get_series');
export function serienInfoUrl(l: XtreamLogin, serienId: string): string {
  return `${playerApiUrl(l, 'get_series_info')}&series_id=${encodeURIComponent(serienId)}`;
}

/** Film-Adresse: {host}/movie/{user}/{pass}/{id}.{ext} */
export function filmUrl(l: XtreamLogin, streamId: string, ext: string): string {
  const basis = normalisiereHost(l.host) ?? l.host;
  return `${basis}/movie/${encodeURIComponent(l.username)}/${encodeURIComponent(l.password)}/${streamId}.${ext}`;
}

/** Folgen-Adresse: {host}/series/{user}/{pass}/{id}.{ext} */
export function folgeUrl(l: XtreamLogin, folgenId: string, ext: string): string {
  const basis = normalisiereHost(l.host) ?? l.host;
  return `${basis}/series/${encodeURIComponent(l.username)}/${encodeURIComponent(l.password)}/${folgenId}.${ext}`;
}

/* ---------- Lese-Helfer (dulden fehlende/fremde Felder) ---------- */

function alsText(w: unknown): string | null {
  if (typeof w === 'string') return w.trim() || null;
  if (typeof w === 'number' && Number.isFinite(w)) return String(w);
  return null;
}
function alsZahl(w: unknown): number | null {
  const n = typeof w === 'string' ? Number(w) : typeof w === 'number' ? w : NaN;
  return Number.isFinite(n) ? n : null;
}
function alsListe(w: unknown): Record<string, unknown>[] {
  return Array.isArray(w) ? w.filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null) : [];
}
function jahr(roh: Record<string, unknown>, titel: string): number | null {
  const direkt = alsZahl(roh.year);
  if (direkt && direkt > 1900 && direkt < 2100) return direkt;
  const datum = alsText(roh.releaseDate) ?? alsText(roh.release_date) ?? alsText(roh.added);
  if (datum) {
    const j = jahrAusTitel(datum) ?? jahrAusTitel(new Date(Number(datum) * 1000).toISOString());
    if (j) return j;
  }
  return jahrAusTitel(titel);
}
function genres(roh: unknown): string[] {
  const text = alsText(roh);
  if (!text) return [];
  return [...new Set(text.split(/[,/|;]/).map((g) => g.trim()).filter(Boolean))];
}

/* ---------- Kategorien ---------- */

export interface XtreamKategorie {
  id: string;
  name: string;
}

export function leseKategorien(roh: unknown): XtreamKategorie[] {
  return alsListe(roh).flatMap((k) => {
    const id = alsText(k.category_id);
    const name = alsText(k.category_name);
    return id && name ? [{ id, name }] : [];
  });
}

/* ---------- Filme ---------- */

export function leseFilme(
  roh: unknown,
  login: XtreamLogin,
  quelleId: string,
  quelleName: string,
  kategorie: (id: string) => string | null,
): VodItem[] {
  return alsListe(roh).flatMap((s) => {
    const streamId = alsText(s.stream_id);
    const titel = alsText(s.name);
    if (!streamId || !titel) return [];
    const ext = (alsText(s.container_extension) ?? 'mp4').replace(/^\./, '');
    const katName = kategorie(alsText(s.category_id) ?? '');
    const dauerMin = alsZahl(s.episode_run_time);
    return [
      {
        id: hash(`xtream-film:${quelleId}:${streamId}`),
        titel,
        originalTitel: alsText(s.o_name) ?? null,
        jahr: jahr(s, titel),
        typ: 'film',
        genre: katName ? [katName] : [],
        beschreibung: null,
        posterUrl: alsText(s.stream_icon) ?? alsText(s.cover),
        laufzeit: dauerMin,
        quelleId,
        quelleName,
        prioritaet: XTREAM_PRIO,
        streamUrl: filmUrl(login, streamId, ext),
        tmdbId: alsZahl(s.tmdb_id ?? s.tmdb),
        zuletztGesehen: null,
      } satisfies VodItem,
    ];
  });
}

/* ---------- Serien ---------- */

export function leseSerien(
  roh: unknown,
  quelleId: string,
  quelleName: string,
): VodItem[] {
  return alsListe(roh).flatMap((s) => {
    const serienId = alsText(s.series_id);
    const titel = alsText(s.name);
    if (!serienId || !titel) return [];
    return [
      {
        id: hash(`xtream-serie:${quelleId}:${serienId}`),
        titel,
        originalTitel: null,
        jahr: jahr(s, titel),
        typ: 'serie',
        genre: genres(s.genre),
        beschreibung: alsText(s.plot),
        posterUrl: alsText(s.cover),
        laufzeit: null,
        quelleId,
        quelleName,
        prioritaet: XTREAM_PRIO,
        streamUrl: null,
        tmdbId: alsZahl(s.tmdb ?? s.tmdb_id),
        zuletztGesehen: null,
        // Die Kennung der Serie beim Anbieter, um später die Staffeln nachzuladen.
        extern: { dienst: 'xtream-series', url: serienId },
      } satisfies VodItem,
    ];
  });
}

/** Liest Staffeln und Folgen aus get_series_info. */
export function leseSerienInfo(roh: unknown, login: XtreamLogin): VodStaffel[] {
  if (typeof roh !== 'object' || !roh || !('episodes' in roh)) return [];
  const folgenRoh = (roh as { episodes: unknown }).episodes;
  if (typeof folgenRoh !== 'object' || !folgenRoh) return [];
  const staffeln: VodStaffel[] = [];
  for (const [staffelNr, liste] of Object.entries(folgenRoh as Record<string, unknown>)) {
    const folgen: VodFolge[] = alsListe(liste).flatMap((e, i) => {
      const id = alsText(e.id);
      if (!id) return [];
      const ext = (alsText(e.container_extension) ?? 'mp4').replace(/^\./, '');
      const info = typeof e.info === 'object' && e.info ? (e.info as Record<string, unknown>) : {};
      const dauer = alsText(info.duration);
      return [
        {
          id,
          nummer: alsZahl(e.episode_num) ?? i + 1,
          titel: alsText(e.title) ?? `Folge ${alsZahl(e.episode_num) ?? i + 1}`,
          streamUrl: folgeUrl(login, id, ext),
          laufzeit: dauerMinuten(dauer),
          beschreibung: alsText(info.plot),
          standbild: alsText(info.movie_image) ?? alsText(info.cover_big),
        } satisfies VodFolge,
      ];
    });
    if (folgen.length) staffeln.push({ nummer: Number(staffelNr) || staffeln.length + 1, folgen: folgen.sort((a, b) => a.nummer - b.nummer) });
  }
  return staffeln.sort((a, b) => a.nummer - b.nummer);
}

/** „01:32:40" oder „92" → Minuten. */
export function dauerMinuten(roh: string | null): number | null {
  if (!roh) return null;
  const teile = roh.split(':').map(Number);
  if (teile.length === 3) {
    const [h, m, s] = teile;
    if (h !== undefined && m !== undefined && s !== undefined && Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      return Math.round((h * 3600 + m * 60 + s) / 60);
    }
  }
  const n = Number(roh);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
