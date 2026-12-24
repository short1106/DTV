// Dulidan TV – Stream-Proxy als Cloudflare Worker.
// Einziger Endpunkt: GET/HEAD /p?u=<base64url der Ziel-URL>
// Setzt Referer/Origin/User-Agent des Ziels, reicht Range durch, schreibt HLS-Playlists
// auf sich selbst um und folgt Weiterleitungen serverseitig. Speichert nichts, loggt nichts.

import { dekodiereZiel, istPlaylist, schreibePlaylistUm } from './rewrite';
import { uebersetzeTon, type Env } from './uebersetzer';

const PLAYER_UA = 'VLC/3.0.20 LibVLC/3.0.20';
const ZEITLIMIT_MS = 15_000;
const CACHE_SEGMENT = 'public, max-age=2592000'; // 30 Tage
const CACHE_PLAYLIST = 'public, max-age=10';

function corsKopf(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
    'Access-Control-Allow-Headers': 'Range,Content-Type',
    'Access-Control-Expose-Headers': 'Content-Length,Content-Range,Accept-Ranges,Content-Type',
    ...extra,
  };
}

function fehler(status: number, ursache: string, detail: string): Response {
  return new Response(JSON.stringify({ error: true, status, ursache, detail }), {
    status,
    headers: corsKopf({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }),
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const anfrage = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsKopf({ 'Access-Control-Max-Age': '86400' }) });
    }
    // Server-Übersetzung: Ton rein, fertige Untertitel raus (für schwache Geräte wie Fire TV).
    if (anfrage.pathname === '/uebersetze') {
      return uebersetzeTon(request, env);
    }
    if (anfrage.pathname !== '/p') {
      return fehler(404, 'kein_endpunkt', 'Nur /p?u=<base64url> wird bedient.');
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return fehler(405, 'methode', 'Nur GET, HEAD und OPTIONS.');
    }

    const kodiert = anfrage.searchParams.get('u');
    if (!kodiert) return fehler(400, 'kein_ziel', 'Parameter u fehlt.');
    let ziel: URL;
    try {
      ziel = new URL(dekodiereZiel(kodiert));
      if (!/^https?:$/.test(ziel.protocol)) throw new Error('protokoll');
    } catch {
      return fehler(400, 'ungueltiges_ziel', 'u ist keine gültige http(s)-Adresse.');
    }

    // Kopfzeilen, die das Ziel von einem echten Player erwartet.
    const kopf = new Headers({
      'User-Agent': PLAYER_UA,
      Referer: `${ziel.origin}/`,
      Origin: ziel.origin,
      Accept: '*/*',
    });
    const range = request.headers.get('Range');
    if (range) kopf.set('Range', range);

    let antwort: Response;
    const abbruch = new AbortController();
    const uhr = setTimeout(() => abbruch.abort(), ZEITLIMIT_MS);
    try {
      antwort = await fetch(ziel.href, {
        method: request.method,
        headers: kopf,
        redirect: 'follow', // 302 serverseitig verfolgen, nicht an den Client geben
        signal: abbruch.signal,
      });
    } catch (e) {
      clearTimeout(uhr);
      const abgebrochen = e instanceof Error && e.name === 'AbortError';
      return abgebrochen
        ? fehler(504, 'timeout', `Keine Antwort nach ${ZEITLIMIT_MS / 1000} s.`)
        : fehler(502, 'nicht_erreichbar', 'Das Ziel ist nicht erreichbar.');
    }
    clearTimeout(uhr);

    if (antwort.status === 403) return fehler(403, 'verweigert', 'Das Ziel verweigert den Zugriff (403).');
    if (antwort.status === 404) return fehler(404, 'nicht_gefunden', 'Das Ziel meldet 404.');

    const inhaltstyp = antwort.headers.get('Content-Type');
    const endgueltig = antwort.url || ziel.href;

    // HLS-Playlists umschreiben, damit alle Segmente wieder über den Proxy laufen.
    if (request.method === 'GET' && istPlaylist(inhaltstyp, endgueltig)) {
      const text = await antwort.text();
      // Nur echte HLS-Manifeste umschreiben, keine reinen Senderlisten (#EXTINF ohne #EXT-X-).
      if (/#EXT-X-(STREAM-INF|TARGETDURATION)/i.test(text)) {
        const umgeschrieben = schreibePlaylistUm(text, endgueltig, anfrage.origin);
        return new Response(umgeschrieben, {
          status: 200,
          headers: corsKopf({ 'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8', 'Cache-Control': CACHE_PLAYLIST }),
        });
      }
      // Senderliste o. Ä.: unverändert, nur mit CORS, damit das Laden von Quellen klappt.
      return new Response(text, {
        status: 200,
        headers: corsKopf({ 'Content-Type': inhaltstyp ?? 'application/vnd.apple.mpegurl', 'Cache-Control': CACHE_PLAYLIST }),
      });
    }

    // Segmente/Dateien unverändert durchreichen, mit CORS und Range-Infos.
    const aus = new Headers();
    for (const name of ['Content-Type', 'Content-Length', 'Content-Range', 'Last-Modified', 'ETag']) {
      const wert = antwort.headers.get(name);
      if (wert) aus.set(name, wert);
    }
    aus.set('Accept-Ranges', antwort.headers.get('Accept-Ranges') ?? 'bytes');
    aus.set('Cache-Control', antwort.status === 206 ? CACHE_PLAYLIST : CACHE_SEGMENT);
    for (const [k, v] of Object.entries(corsKopf())) aus.set(k, v);

    return new Response(request.method === 'HEAD' ? null : antwort.body, {
      status: antwort.status,
      statusText: antwort.statusText,
      headers: aus,
    });
  },
};
