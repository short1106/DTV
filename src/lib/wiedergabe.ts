import type HlsKlasse from 'hls.js';
import type { ErrorData } from 'hls.js';
import type { Qualitaet } from '../types';
import { artAusStatus, istMixedContent, type FehlerArt, unterscheideFehler } from './netz';
import { diagnose } from './pruefung';
import { mitProxy, streamTyp } from './url';

export interface WiedergabeOptionen {
  /** Proxy-Vorlage oder null für den direkten Weg */
  proxy: string | null;
  qualitaet: Qualitaet;
  beiFehler: (art: FehlerArt) => void;
}

const HLS_MIME = 'application/vnd.apple.mpegurl';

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
  const typ = streamTyp(originalUrl);
  // Viele Server können auch https. Auf einer https-Seite ist das der einzige direkte Weg.
  const url = !o.proxy && istMixedContent(originalUrl) ? originalUrl.replace(/^http:/, 'https:') : originalUrl;
  const mitWeg = (ziel: string): string => (o.proxy ? mitProxy(o.proxy, ziel) : ziel);

  const melde = (art: FehlerArt): void => {
    if (beendet) return;
    // Der https-Versuch ist gescheitert: den eigentlichen Grund nennen.
    o.beiFehler(url !== originalUrl && (art === 'netzwerk' || art === 'cors') ? 'unsicher' : art);
  };

  const nativ = (): void => {
    const beiFehler = (): void => {
      const code = video.error?.code;
      if (code === MediaError.MEDIA_ERR_DECODE) return melde('codec');
      // Das Video-Element verrät den Grund nicht, also kurz nachfragen.
      void diagnose(mitWeg(url)).then((art) => {
        // Bei CORS kam das Video-Element trotzdem an die Daten, konnte sie aber nicht lesen.
        melde(art === null || art === 'cors' ? 'codec' : art);
      });
    };
    video.addEventListener('error', beiFehler);
    video.src = mitWeg(url);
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
    const hls = new Hls({
      backBufferLength: 30,
      maxBufferLength: 30,
      // Eigene Versuche zählt der Player (höchstens zwei); die Hänger-Erkennung übernimmt der 12-s-Timer.
      fragLoadPolicy: zweiVersuche(4000, 12_000),
      manifestLoadPolicy: zweiVersuche(6000, 10_000),
      playlistLoadPolicy: zweiVersuche(6000, 10_000),
      ...(o.proxy ? { loader: proxyLoader(Hls, o.proxy) } : {}),
    });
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
      // hls.js ist eine vollwertige HLS-Umsetzung: Schlägt sie fehl, ist der Fehler echt.
      // (Kein Rückfall auf das <video>-Element – dessen natives HLS gibt es nur auf iOS/Safari,
      //  wo hls.js gar nicht erst unterstützt wird und oben schon der native Weg läuft.)
      void hlsFehlerart(Hls, daten, mitWeg(url)).then(melde);
    });
    hls.loadSource(url);
    hls.attachMedia(video);
  };

  const mitDash = async (): Promise<void> => {
    const { MediaPlayer } = await import('dashjs');
    if (beendet) return;
    const player = MediaPlayer().create();
    aufraeumen = () => player.destroy();
    player.updateSettings({ debug: { logLevel: 0 } });
    if (o.proxy) {
      const originale = new Map<string, string>();
      player.addRequestInterceptor((anfrage) => {
        const ziel = mitWeg(anfrage.url);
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
        void diagnose(mitWeg(url)).then((art) => melde(art ?? 'format'));
      } else melde('codec');
    });
    player.initialize(video, url, false);
  };

  if (typ === 'protokoll') queueMicrotask(() => melde('protokoll'));
  else {
    const start = typ === 'dash' ? mitDash : typ === 'datei' ? async () => nativ() : mitHls;
    start().catch(() => melde(navigator.onLine ? 'netzwerk' : 'offline'));
  }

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

/** Lädt alles über den Proxy, zeigt hls.js aber weiter die Originaladressen, damit relative Pfade stimmen. */
function proxyLoader(Hls: typeof HlsKlasse, vorlage: string): typeof HlsKlasse.DefaultConfig.loader {
  return class extends Hls.DefaultConfig.loader {
    load(...[kontext, konfig, rueckruf]: Parameters<InstanceType<typeof HlsKlasse.DefaultConfig.loader>['load']>): void {
      const original = kontext.url;
      kontext.url = mitProxy(vorlage, original);
      super.load(kontext, konfig, {
        ...rueckruf,
        onSuccess: (antwort, statistik, k, details) => {
          k.url = original;
          antwort.url = original;
          rueckruf.onSuccess(antwort, statistik, k, details);
        },
      });
    }
  };
}
