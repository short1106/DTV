import type { VodTyp } from '../../types';

/**
 * TMDB-Metadaten (optional). Ohne Schlüssel bleibt alles beim Stand der Quelle.
 * Es werden nur Titel und Jahr gesendet – keine persönlichen Daten.
 */
const BASIS = 'https://api.themoviedb.org/3';
export const TMDB_BILD = 'https://image.tmdb.org/t/p/w500';

/** Genre-Kennungen von TMDB auf deutsche Namen (Film + Serie). */
export const TMDB_GENRES: Record<number, string> = {
  28: 'Action', 12: 'Abenteuer', 16: 'Animation', 35: 'Komödie', 80: 'Krimi', 99: 'Dokumentation',
  18: 'Drama', 10751: 'Familie', 14: 'Fantasy', 36: 'Historie', 27: 'Horror', 10402: 'Musik',
  9648: 'Mystery', 10749: 'Liebesfilm', 878: 'Science Fiction', 10770: 'TV-Film', 53: 'Thriller',
  10752: 'Kriegsfilm', 37: 'Western', 10759: 'Action & Abenteuer', 10762: 'Kids', 10763: 'News',
  10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10766: 'Seifenoper', 10767: 'Talk', 10768: 'Krieg & Politik',
};

export interface TmdbTreffer {
  tmdbId: number;
  posterUrl: string | null;
  beschreibung: string | null;
  genre: string[];
  jahr: number | null;
}

/** Suchadresse. typ „film" → /search/movie, „serie" → /search/tv. */
export function tmdbSucheUrl(key: string, typ: VodTyp, titel: string, jahr: number | null): string {
  const pfad = typ === 'serie' ? 'tv' : 'movie';
  const p = new URLSearchParams({ api_key: key, query: titel, language: 'de-DE', include_adult: 'false' });
  if (jahr) p.set(typ === 'serie' ? 'first_air_date_year' : 'year', String(jahr));
  return `${BASIS}/search/${pfad}?${p.toString()}`;
}

function alsZahl(w: unknown): number | null {
  const n = typeof w === 'number' ? w : typeof w === 'string' ? Number(w) : NaN;
  return Number.isFinite(n) ? n : null;
}
function alsText(w: unknown): string | null {
  return typeof w === 'string' && w.trim() ? w.trim() : null;
}

/** Nimmt den ersten Treffer und mappt die für uns nützlichen Felder. null = kein Treffer. */
export function leseTmdbTreffer(roh: unknown): TmdbTreffer | null {
  const treffer =
    typeof roh === 'object' && roh && 'results' in roh ? (roh as { results: unknown }).results : null;
  if (!Array.isArray(treffer) || treffer.length === 0) return null;
  const erster: unknown = treffer[0];
  if (typeof erster !== 'object' || !erster) return null;
  const r = erster as Record<string, unknown>;
  const id = alsZahl(r.id);
  if (id === null) return null;
  const poster = alsText(r.poster_path);
  const datum = alsText(r.release_date) ?? alsText(r.first_air_date);
  const jahr = datum ? alsZahl(datum.slice(0, 4)) : null;
  const genreIds = Array.isArray(r.genre_ids) ? r.genre_ids : [];
  const genre = genreIds.flatMap((g) => {
    const n = alsZahl(g);
    const name = n !== null ? TMDB_GENRES[n] : undefined;
    return name ? [name] : [];
  });
  return {
    tmdbId: id,
    posterUrl: poster ? `${TMDB_BILD}${poster}` : null,
    beschreibung: alsText(r.overview),
    genre,
    jahr,
  };
}
