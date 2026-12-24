import { istNativ, nativHoleText } from './nativ';

export type FehlerArt =
  | 'offline'
  | 'netzwerk'
  | 'cors'
  | 'unsicher'
  | 'mixed_content'
  | 'gesperrt'
  | 'referer_blocked'
  | 'ua_blocked'
  | 'geo_blocked'
  | 'token_expired'
  | 'nichtGefunden'
  | 'server'
  | 'timeout'
  | 'codec'
  | 'format'
  | 'protokoll';

export const FEHLERTEXT: Record<FehlerArt, { titel: string; text: string }> = {
  offline: { titel: 'Keine Internetverbindung', text: 'Prüfe WLAN oder Mobilfunk und versuche es dann noch einmal.' },
  netzwerk: { titel: 'Server nicht erreichbar', text: 'Der Server antwortet nicht. Oft ist der Sender abgeschaltet oder gerade überlastet.' },
  cors: {
    titel: 'Vom Browser blockiert (CORS)',
    text: 'Der Server läuft, erlaubt aber keine Wiedergabe auf anderen Webseiten. Über einen Proxy klappt es meistens.',
  },
  unsicher: {
    titel: 'Unverschlüsselte Adresse blockiert',
    text: 'Der Stream nutzt http, diese Seite https. Browser sperren das. Über einen Proxy oder in der Fire-TV-App kann er laufen.',
  },
  mixed_content: {
    titel: 'Unverschlüsselte Adresse blockiert',
    text: 'Der Stream nutzt http, diese Seite https. Browser sperren das. Über den Proxy oder in der Fire-TV-App läuft er.',
  },
  gesperrt: { titel: 'Zugriff verweigert (403)', text: 'Der Sender ist in deinem Land gesperrt oder verlangt eine Anmeldung.' },
  referer_blocked: {
    titel: 'Herkunft blockiert',
    text: 'Der Server verlangt eine bestimmte Herkunft (Referer). Über den Proxy klappt es meistens.',
  },
  ua_blocked: {
    titel: 'Abspieler blockiert',
    text: 'Der Server lässt nur bestimmte Player zu. Über den Proxy klappt es meistens.',
  },
  geo_blocked: { titel: 'Regional gesperrt', text: 'Dieser Stream ist in deinem Land gesperrt (Geoblocking).' },
  token_expired: {
    titel: 'Zugang abgelaufen',
    text: 'Die Zugangs-Adresse ist abgelaufen. Lade die Quelle neu, dann gibt es eine frische Adresse.',
  },
  nichtGefunden: { titel: 'Stream nicht gefunden (404)', text: 'Die Adresse gibt es nicht mehr. Lade die Quelle neu oder wähle einen anderen Sender.' },
  server: { titel: 'Fehler beim Anbieter', text: 'Der Server des Senders meldet eine Störung. Versuche es später noch einmal.' },
  timeout: { titel: 'Zeitüberschreitung', text: 'Nach 12 Sekunden kam kein Bild. Der Sender ist offline oder sehr langsam.' },
  codec: { titel: 'Format nicht unterstützt', text: 'Dieses Gerät kann Bild oder Ton des Senders nicht dekodieren.' },
  format: { titel: 'Kein abspielbarer Stream', text: 'Unter der Adresse liegt etwas anderes als ein Videostream.' },
  protokoll: { titel: 'Protokoll nicht unterstützt', text: 'Adressen wie rtmp:// oder udp:// kann kein Browser abspielen. Auch ein Proxy hilft hier nicht.' },
};

export class NetzFehler extends Error {
  constructor(readonly art: FehlerArt) {
    super(FEHLERTEXT[art].titel);
    this.name = 'NetzFehler';
  }
}

export function artAusStatus(status: number): FehlerArt | null {
  if (status >= 200 && status < 400) return null;
  if (status === 401 || status === 403 || status === 451) return 'gesperrt';
  if (status === 404 || status === 410) return 'nichtGefunden';
  if (status === 408 || status === 504) return 'timeout';
  return status >= 500 ? 'server' : 'nichtGefunden';
}

export function istMixedContent(url: string): boolean {
  return !istNativ && location.protocol === 'https:' && url.startsWith('http:');
}

/** fetch mit Zeitlimit bis zu den Antwort-Kopfzeilen. */
export async function fetchMitLimit(url: string, ms: number, init: RequestInit = {}): Promise<{ antwort: Response; abbrechen: () => void }> {
  const steuerung = new AbortController();
  const uhr = setTimeout(() => steuerung.abort(), ms);
  try {
    const antwort = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', ...init, signal: steuerung.signal });
    return { antwort, abbrechen: () => steuerung.abort() };
  } catch (e) {
    throw steuerung.signal.aborted ? new NetzFehler('timeout') : e;
  } finally {
    clearTimeout(uhr);
  }
}

/**
 * fetch meldet CORS- und Netzwerkfehler gleich. Eine no-cors-Anfrage trennt beides:
 * Kommt sie durch, lebt der Server und nur CORS blockiert.
 */
export async function unterscheideFehler(url: string): Promise<FehlerArt> {
  if (!navigator.onLine) return 'offline';
  if (istMixedContent(url)) return 'unsicher';
  try {
    const { abbrechen } = await fetchMitLimit(url, 6000, { mode: 'no-cors', cache: 'no-store' });
    abbrechen();
    return 'cors';
  } catch (e) {
    return e instanceof NetzFehler ? e.art : 'netzwerk';
  }
}

export const warte = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

/** Zweiter Versuch lohnt nur, wenn die Störung vorübergehend sein kann. */
export const lohntRetry = (art: FehlerArt): boolean => art === 'netzwerk' || art === 'server';

/** Höchstens zwei Versuche mit Pause dazwischen. */
export async function mitRetry<T>(aktion: () => Promise<T>, pauseMs = 1500): Promise<T> {
  try {
    return await aktion();
  } catch (e) {
    if (!(e instanceof NetzFehler) || !lohntRetry(e.art)) throw e;
    await warte(pauseMs);
    return aktion();
  }
}

async function holeTextEinmal(url: string): Promise<string> {
  const limit = 30_000;
  if (istNativ) {
    let ergebnis;
    try {
      ergebnis = await nativHoleText(url, limit);
    } catch {
      throw new NetzFehler(navigator.onLine ? 'netzwerk' : 'offline');
    }
    const art = artAusStatus(ergebnis.status);
    if (art) throw new NetzFehler(art);
    return ergebnis.text;
  }
  try {
    const { antwort } = await fetchMitLimit(url, limit, { cache: 'no-cache' });
    const art = artAusStatus(antwort.status);
    if (art) throw new NetzFehler(art);
    return await antwort.text();
  } catch (e) {
    throw e instanceof NetzFehler ? e : new NetzFehler(await unterscheideFehler(url));
  }
}

export const holeText = (url: string): Promise<string> => mitRetry(() => holeTextEinmal(url));
