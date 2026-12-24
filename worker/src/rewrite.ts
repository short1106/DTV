// Reiner, framework-freier Kern des Stream-Proxys: Ziel-Kodierung und Playlist-Rewrite.
// Wird vom Worker (index.ts) und von den Vitest-Tests genutzt.

/** URL -> base64url ohne Polsterung. In Browser und Cloudflare-Worker gleich. */
export function kodiereZiel(url: string): string {
  const bytes = new TextEncoder().encode(url);
  let roh = '';
  for (const b of bytes) roh += String.fromCharCode(b);
  return btoa(roh).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** base64url -> URL. Wirft bei Unsinn. */
export function dekodiereZiel(code: string): string {
  const roh = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(roh, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Baut die Proxy-Adresse `${basis}/p?u=<kodiert>`. */
export function proxyZiel(proxyBasis: string, url: string): string {
  return `${proxyBasis.replace(/\/+$/, '')}/p?u=${kodiereZiel(url)}`;
}

/** Erkennt eine HLS-Playlist an Inhaltstyp oder Endung. */
export function istPlaylist(inhaltstyp: string | null, url: string): boolean {
  const t = (inhaltstyp ?? '').toLowerCase();
  if (t.includes('mpegurl')) return true;
  if (/\.m3u8?(\?|$)/i.test(url)) return true;
  return false;
}

// Tags, deren Adresse in einem URI="…"-Attribut steckt.
const URI_ATTRIBUT = /^#EXT-X-(KEY|MEDIA|MAP|I-FRAME-STREAM-INF|SESSION-KEY|PART|PRELOAD-HINT|RENDITION-REPORT)/i;

function absolut(wert: string, basis: string): string {
  try {
    return new URL(wert, basis).href;
  } catch {
    return wert;
  }
}

/**
 * Schreibt alle Segment-, Varianten- und Schlüssel-Adressen einer HLS-Playlist auf
 * `${proxyBasis}/p?u=` um. Relative Adressen werden gegen `basis` (die endgültige,
 * ggf. weitergeleitete Playlist-URL) aufgelöst. Master- und Media-Playlists.
 */
export function schreibePlaylistUm(text: string, basis: string, proxyBasis: string): string {
  const umschreiben = (wert: string): string => proxyZiel(proxyBasis, absolut(wert, basis));

  const ergebnis = text.split(/\r?\n/).map((zeile) => {
    const t = zeile.trim();
    if (!t) return zeile;
    if (t.startsWith('#')) {
      // Adresse in einem URI="…"-Attribut (EXT-X-KEY, EXT-X-MAP, …).
      if (URI_ATTRIBUT.test(t)) {
        return zeile.replace(/URI="([^"]*)"/i, (_g, wert: string) => `URI="${umschreiben(wert)}"`);
      }
      // Reine Tag-/Kommentarzeile (auch EXT-X-STREAM-INF): bleibt stehen,
      // die zugehörige Varianten-Adresse folgt als eigene Zeile unten.
      return zeile;
    }
    // Keine Kommentarzeile: Segment- oder Varianten-Adresse.
    return umschreiben(t);
  });

  return ergebnis.join('\n');
}
