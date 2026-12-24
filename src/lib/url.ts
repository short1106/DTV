export type StreamTyp = 'hls' | 'dash' | 'datei' | 'embed' | 'unbekannt' | 'protokoll';

/** Schneller, stabiler 53-Bit-Hash (cyrb53) als kurze Kennung. Nicht für Sicherheit gedacht. */
export function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Löst relative Adressen auf. null, wenn daraus keine abspielbare Adresse wird. */
export function loeseUrlAuf(roh: string, basis?: string | null): string | null {
  const text = roh.trim();
  if (!text) return null;
  const absolut = /^[a-z][a-z0-9+.-]*:/i.test(text);
  if (!absolut && (!basis || /\s/.test(text))) return null;
  try {
    const url = new URL(text, basis ?? undefined);
    return /^(https?|rtmps?|rtsp|udp|rtp|mms):$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** Vergleichsform: ohne Fragment, Standardport, doppelte und schließende Schrägstriche. Die Query bleibt, weil sie Streams unterscheiden kann. */
export function normalisiereUrl(roh: string): string {
  try {
    const url = new URL(roh.trim());
    url.hash = '';
    url.pathname = url.pathname.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
    return url.href;
  } catch {
    return roh.trim();
  }
}

export interface EmbedInfo {
  dienst: 'YouTube' | 'Twitch' | 'Dailymotion';
  /** null: Seite lässt sich nicht einbetten, nur extern öffnen */
  embedUrl: string | null;
}

export function embedInfo(roh: string, elternHost = 'localhost'): EmbedInfo | null {
  let url: URL;
  try {
    url = new URL(roh);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|go|player|geo)\./, '');
  const teile = url.pathname.split('/').filter(Boolean);
  const [erster, zweiter] = teile;
  // Direkte Streams auf Dienst-Hosts nicht abfangen
  if (/\.(m3u8|mpd|mp4)$/i.test(url.pathname)) return null;

  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'youtu.be') {
    const id =
      host === 'youtu.be'
        ? erster
        : (url.searchParams.get('v') ?? (['live', 'embed', 'shorts'].includes(erster ?? '') ? zweiter : undefined));
    const basis = 'https://www.youtube-nocookie.com/embed/';
    if (id && /^[\w-]{11}$/.test(id)) return { dienst: 'YouTube', embedUrl: `${basis}${id}?autoplay=1&playsinline=1` };
    if (erster === 'channel' && zweiter)
      return { dienst: 'YouTube', embedUrl: `${basis}live_stream?channel=${encodeURIComponent(zweiter)}&autoplay=1&playsinline=1` };
    return { dienst: 'YouTube', embedUrl: null };
  }
  if (host === 'twitch.tv') {
    const eltern = `parent=${encodeURIComponent(elternHost)}&autoplay=true`;
    const kanal = url.searchParams.get('channel') ?? erster;
    if (erster === 'videos' && zweiter)
      return { dienst: 'Twitch', embedUrl: `https://player.twitch.tv/?video=${encodeURIComponent(zweiter)}&${eltern}` };
    return {
      dienst: 'Twitch',
      embedUrl: kanal ? `https://player.twitch.tv/?channel=${encodeURIComponent(kanal)}&${eltern}` : null,
    };
  }
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const id = host === 'dai.ly' ? erster : teile[teile.indexOf('video') + 1];
    const gueltig = id && (host === 'dai.ly' || teile.includes('video'));
    return {
      dienst: 'Dailymotion',
      embedUrl: gueltig ? `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(id.split('_')[0] ?? id)}` : null,
    };
  }
  return null;
}

export function streamTyp(roh: string): StreamTyp {
  if (embedInfo(roh)) return 'embed';
  let url: URL;
  try {
    url = new URL(roh);
  } catch {
    return 'protokoll';
  }
  if (!/^https?:$/.test(url.protocol)) return 'protokoll';
  const pfad = url.pathname.toLowerCase();
  if (/\.m3u8?$/.test(pfad)) return 'hls';
  if (/\.mpd$/.test(pfad)) return 'dash';
  if (/\.(mp4|m4v|webm|mov|mkv|mp3|aac|ogg|m4a)$/.test(pfad)) return 'datei';
  if (/m3u8/i.test(roh)) return 'hls';
  if (/\.mpd|\/dash\b/i.test(roh)) return 'dash';
  return 'unbekannt';
}

/**
 * Baut die Proxy-Adresse. `{url}` wird kodiert eingesetzt, `{rohurl}` unkodiert.
 * Ohne Platzhalter wird angehängt: kodiert nach „=" oder „?", sonst unverändert.
 */
export function mitProxy(vorlage: string, ziel: string): string {
  const v = vorlage.trim();
  if (!v) return ziel;
  if (v.includes('{url}')) return v.replace('{url}', () => encodeURIComponent(ziel));
  if (v.includes('{rohurl}')) return v.replace('{rohurl}', () => ziel);
  if (/[=?]$/.test(v)) return v + encodeURIComponent(ziel);
  return `${v.replace(/\/$/, '')}/${ziel}`;
}

export function hostVon(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
