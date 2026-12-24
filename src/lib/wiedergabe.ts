import type HlsKlasse from 'hls.js';
import type { ErrorData } from 'hls.js';
import type { Qualitaet } from '../types';
import { artAusStatus, istMixedContent, type FehlerArt, unterscheideFehler } from './netz';
import { proxyZiel, tokenInfo } from './proxy';
import { diagnose } from './pruefung';
import { streamTyp } from './url';

export interface WiedergabeOptionen {
  /** Basis-URL des Stream-Proxys (Worker) oder null, wenn keiner eingerichtet ist. */
  proxyBasis: string | null;
  /** true: sofort über den Proxy. false: erst direkt, bei CORS/403 automatisch über den Proxy. */
  proxyErzwingen: boolean;
  qualitaet: Qualitaet;
  beiFehler: (art: FehlerArt) => void;
}

const HLS_MIME = 'application/vnd.apple.mpegurl';

// Fehler, bei denen ein zweiter Versuch über den Proxy lohnt.
const PROXY_HILFT: FehlerArt[] = ['cors', 'gesperrt', 'unsicher', 'mixed_content', 'referer_blocked', 'ua_blocked', 'geo_blocked'];

/** hls.js-Ladepolitik: ein Wiederholversuch, dann Fehler – kein endloses Nachladen. */
function zweiVersuche(erstByteMs: number, ladeMs: number) {
  return {
    default: {
      maxTimeToFirstByteMs: erstByteMs,
      maxLoadTimeMs: ladeMs,
      timeoutRetry: { maxNumRetry: 1, retryDelayMs: 0, maxRetryDelayMs: 0 },
      errorRetry: { maxNumRetry: 1, retryDelayMs: 1000, maxRetryDelayMs: 2000 },
    },
  };
}

function leereVideo(video: HTMLVideoElement): void {
  video.removeAttribute('src');
  video.load();
}

/** Startet einen Stream und liefert die Funktion zum Aufräumen. */
export function starteWiedergabe(video: HTMLVideoElement, originalUrl: string, o: WiedergabeOptionen): () => void {
  let beendet = false;
  let aufraeumen: (() => void) | null = null;
  let ueberProxy = o.proxyErzwingen && !!o.proxyBasis;
  let gewechselt = false;
  const typ = streamTyp(originalUrl);

  // Direkter Weg: Mixed Content nach Möglichkeit auf https heben (viele Server können beides).
  const direktUrl = istMixedContent(originalUrl) ? originalUrl.replace(/^http:/, 'https:') : originalUrl;
  const quelle = (): string => (ueberProxy ? proxyZiel(o.proxyBasis, originalUrl) : direktUrl);

  const melde = (roh: FehlerArt): void => {
    if (beendet) return;
    // Abgelaufener Token (?token=/?exp=) sieht wie 403/404 aus – ein Proxy hilft hier nicht.
    const art: FehlerArt = (roh === 'gesperrt' || roh === 'nichtGefunden') && tokenInfo(originalUrl).abgelaufen ? 'token_expired' : roh;
    // Automatischer Fallback auf den Proxy – ohne Dialog, nur einmal.
    if (!ueberProxy && !gewechselt && o.proxyBasis && PROXY_HILFT.includes(art)) {
      gewechselt = true;
      ueberProxy = true;
      aufraeumen?.();
      aufraeumen = null;
      starte();
      return;
    }
    o.beiFehler(art);
  };

  const nativ = (): void => {
    const adresse = quelle();
    const beiFehler = (): void => {
      const code = video.error?.code;
      if (code === MediaError.MEDIA_ERR_DECODE) return melde('codec');
      void diagnose(adresse).then((art) => melde(art === null || art === 'cors' ? 'codec' : art));
    };
    video.addEventListener('error', beiFehler);
    video.src = adresse;
    aufraeumen = () => {
      video.removeEventListener('error', beiFehler);
      leereVideo(video);
    };
  };

  const kannNativHls = (): boolean => video.canPlayType(HLS_MIME) !== '';

  const mitHls = async (): Promise<void> => {
    const { default: Hls } = await import('hls.js');
    if (beendet) return;
    if (!Hls.isSupported()) {
      if (kannNativHls()) nativ();
      else melde('codec');
      return;
    }
    const adresse = quelle();
    const hls = new Hls({
      backBufferLength: 30,
      maxBufferLength: 30,
      // Eigene Versuche zählt der Player (höchstens zwei); die Hänger-Erkennung übernimmt der 12-s-Timer.
      fragLoadPolicy: zweiVersuche(4000, 12_000),
      manifestLoadPolicy: zweiVersuche(6000, 10_000),
      playlistLoadPolicy: zweiVersuche(6000, 10_000),
    });
    // Über den Proxy stehen in der Playlist bereits absolute Proxy-Adressen für alle Segmente –
    // ein eigener Loader ist dann nicht nötig.
    let mediaGerettet = false;
    aufraeumen = () => hls.destroy();

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (o.qualitaet === 'auto') return;
      const grenze = Number(o.qualitaet);
      let bestes = 0;
      hls.levels.forEach((l, i) => {
        if (l.height <= grenze && l.height >= (hls.levels[bestes]?.height ?? 0)) bestes = i;
      });
      hls.autoLevelCapping = bestes;
    });

    hls.on(Hls.Events.ERROR, (_ereignis, daten) => {
      if (!daten.fatal || beendet) return;
      if (daten.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaGerettet && !istCodecFehler(daten)) {
        mediaGerettet = true;
        hls.recoverMediaError();
        return;
      }
      void hlsFehlerart(Hls, daten, adresse).then(melde);
    });
    hls.loadSource(adresse);
    hls.attachMedia(video);
  };

  const mitDash = async (): Promise<void> => {
    const { MediaPlayer } = await import('dashjs');
    if (beendet) return;
    const player = MediaPlayer().create();
    aufraeumen = () => player.destroy();
    player.updateSettings({ debug: { logLevel: 0 } });
    const basis = o.proxyBasis;
    if (ueberProxy && basis) {
      const originale = new Map<string, string>();
      player.addRequestInterceptor((anfrage) => {
        const ziel = proxyZiel(basis, anfrage.url);
        originale.set(ziel, anfrage.url);
        anfrage.url = ziel;
        return Promise.resolve(anfrage);
      });
      player.addResponseInterceptor((antwort) => {
        // Relative Segmentadressen müssen sich auf das Original beziehen.
        const ziel = antwort.request.url;
        antwort.url = originale.get(ziel) ?? antwort.url;
        originale.delete(ziel);
        return Promise.resolve(antwort);
      });
    }
    player.on(MediaPlayer.events.STREAM_INITIALIZED, () => {
      if (o.qualitaet === 'auto') return;
      const grenze = Number(o.qualitaet);
      const raten = player
        .getRepresentationsByType('video')
        .filter((r) => r.height <= grenze)
        .map((r) => r.bitrateInKbit);
      if (raten.length) player.updateSettings({ streaming: { abr: { maxBitrate: { video: Math.max(...raten) + 1 } } } });
    });
    player.on(MediaPlayer.events.ERROR, (ereignis) => {
      const fehler: unknown = ereignis.error;
      const code = typeof fehler === 'object' && fehler && 'code' in fehler ? Number(fehler.code) : 0;
      // 10–12 und 25–28: Laden von Manifest oder Segmenten
      if ((code >= 10 && code <= 12) || (code >= 25 && code <= 28)) {
        void diagnose(quelle()).then((art) => melde(art ?? 'format'));
      } else melde('codec');
    });
    // Über den Proxy lädt dashjs das Original; die Interceptoren leiten jede Anfrage um.
    player.initialize(video, ueberProxy ? originalUrl : direktUrl, false);
  };

  function starte(): void {
    if (typ === 'protokoll') {
      queueMicrotask(() => melde('protokoll'));
      return;
    }
    const lauf = typ === 'dash' ? mitDash : typ === 'datei' ? async () => nativ() : mitHls;
    lauf().catch(() => melde(navigator.onLine ? 'netzwerk' : 'offline'));
  }

  starte();

  return () => {
    beendet = true;
    aufraeumen?.();
  };
}

function istCodecFehler(d: ErrorData): boolean {
  return /codec/i.test(d.details);
}

async function hlsFehlerart(Hls: typeof HlsKlasse, d: ErrorData, url: string): Promise<FehlerArt> {
  if (d.type === Hls.ErrorTypes.MEDIA_ERROR || istCodecFehler(d)) return 'codec';
  if (d.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR || d.details === Hls.ErrorDetails.LEVEL_EMPTY_ERROR) return 'format';
  if (/timeout/i.test(d.details)) return 'timeout';
  const status = d.response?.code ?? 0;
  if (status > 0) return artAusStatus(status) ?? 'format';
  if (d.type === Hls.ErrorTypes.NETWORK_ERROR) return unterscheideFehler(d.url ?? url);
  return 'codec';
}
