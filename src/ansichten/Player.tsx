import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { FavoritKnopf, SenderBadges, SenderLogo, useProgramm } from '../komponenten/SenderTeile';
import { Symbol, type SymbolName } from '../komponenten/Symbol';
import { istNativ } from '../lib/nativ';
import { zurueck } from '../lib/navigation';
import { FEHLERTEXT, type FehlerArt, lohntRetry } from '../lib/netz';
import { statusAusFehler } from '../lib/pruefung';
import { embedInfo, hostVon, streamTyp } from '../lib/url';
import { starteWiedergabe } from '../lib/wiedergabe';
import { lies, meldeSenderStatus, merkeGesehen, proxyVorlage, setzeSpielt, useApp } from '../store';
import type { Channel } from '../types';

const HAENGER_MS = 12_000;
const OVERLAY_MS = 3000;

type Phase = { art: 'bereit' | 'laedt' | 'spielt' | 'pause' } | { art: 'fehler'; grund: FehlerArt };

/** Steuert einen Stream: Start, höchstens zwei Versuche, Hänger-Erkennung. */
function useStream(sender: Channel, video: React.RefObject<HTMLVideoElement>) {
  const [autoplay] = useState(() => lies().einstellungen.autoplay);
  const [lauf, setLauf] = useState(() => ({ nr: autoplay ? 1 : 0, proxy: lies().einstellungen.proxyAktiv }));
  const [phase, setPhase] = useState<Phase>({ art: autoplay ? 'laedt' : 'bereit' });

  useEffect(() => {
    const v = video.current;
    if (!v || lauf.nr === 0) return;
    let stoppe: (() => void) | null = null;
    let haenger: ReturnType<typeof setTimeout> | undefined;
    let pause: ReturnType<typeof setTimeout> | undefined;
    let versuch = 0;
    let gesehen = false;
    let vorbei = false;

    const entschaerfe = (): void => {
      clearTimeout(haenger);
      haenger = undefined;
    };
    const scheitere = (grund: FehlerArt): void => {
      entschaerfe();
      vorbei = true;
      stoppe?.();
      setzeSpielt(null);
      setPhase({ art: 'fehler', grund });
      // Fehler auf dem Umweg sagen nichts über den Sender selbst.
      if (!lauf.proxy && grund !== 'offline') meldeSenderStatus(sender.id, statusAusFehler(grund));
    };
    const schaerfe = (): void => {
      haenger ??= setTimeout(() => scheitere('timeout'), HAENGER_MS);
    };
    const beginne = (): void => {
      versuch++;
      setPhase({ art: 'laedt' });
      schaerfe();
      stoppe = starteWiedergabe(v, sender.url, {
        proxy: lauf.proxy ? proxyVorlage() : null,
        qualitaet: lies().einstellungen.bevorzugteQualitaet,
        beiFehler: (art) => {
          entschaerfe();
          stoppe?.();
          if (versuch < 2 && lohntRetry(art)) pause = setTimeout(beginne, 1500 * versuch);
          else scheitere(art);
        },
      });
    };

    const beiBereit = (): void => {
      v.play().catch((e: unknown) => {
        if (vorbei || !(e instanceof DOMException) || e.name !== 'NotAllowedError') return;
        // Ohne Klick erlauben Browser oft nur stummes Abspielen.
        v.muted = true;
        v.play().catch(() => {
          if (vorbei) return;
          entschaerfe();
          setPhase({ art: 'pause' });
        });
      });
    };
    const beiSpiel = (): void => {
      if (vorbei) return;
      entschaerfe();
      setPhase({ art: 'spielt' });
      setzeSpielt(sender);
      if (gesehen) return;
      gesehen = true;
      merkeGesehen(sender);
      meldeSenderStatus(sender.id, 'ok');
    };
    const beiWarten = (): void => {
      if (vorbei || v.paused) return;
      schaerfe();
      setPhase({ art: 'laedt' });
    };
    const beiPause = (): void => {
      if (vorbei || !gesehen) return;
      entschaerfe();
      setPhase({ art: 'pause' });
    };
    // Nur der erste Start läuft von selbst; nach einer Pause entscheidet der Nutzer.
    const beiCanplay = (): void => {
      if (!gesehen) beiBereit();
    };

    v.addEventListener('canplay', beiCanplay);
    v.addEventListener('playing', beiSpiel);
    v.addEventListener('waiting', beiWarten);
    v.addEventListener('pause', beiPause);
    beginne();
    return () => {
      vorbei = true;
      entschaerfe();
      clearTimeout(pause);
      v.removeEventListener('canplay', beiCanplay);
      v.removeEventListener('playing', beiSpiel);
      v.removeEventListener('waiting', beiWarten);
      v.removeEventListener('pause', beiPause);
      stoppe?.();
      setzeSpielt(null);
    };
  }, [sender, lauf, video]);

  const starte = useCallback((proxy?: boolean) => setLauf((l) => ({ nr: l.nr + 1, proxy: proxy ?? l.proxy })), []);
  const wechsle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (lauf.nr === 0) starte();
    else if (v.paused) v.play().catch(() => starte());
    else v.pause();
  }, [lauf.nr, starte, video]);

  return { phase, starte, wechsle, ueberProxy: lauf.proxy };
}

function useVollbild(ziel: React.RefObject<HTMLElement>, video: React.RefObject<HTMLVideoElement>) {
  const [an, setAn] = useState(() => document.fullscreenElement !== null);
  useEffect(() => {
    const beiWechsel = (): void => setAn(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', beiWechsel);
    return () => {
      document.removeEventListener('fullscreenchange', beiWechsel);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);
  const schalte = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    const v = video.current;
    if (document.fullscreenEnabled) ziel.current?.requestFullscreen().catch(() => undefined);
    // Das iPhone kennt Vollbild nur für das Video selbst.
    else if (v && 'webkitEnterFullscreen' in v && typeof v.webkitEnterFullscreen === 'function') v.webkitEnterFullscreen();
  }, [video, ziel]);
  return { an, schalte };
}

function PlayerKnopf({ symbol, text, onClick, haupt }: { symbol: SymbolName; text: string; onClick: () => void; haupt?: boolean }) {
  return (
    <button
      type="button"
      aria-label={text}
      title={text}
      data-start={haupt || undefined}
      onClick={onClick}
      className={`balken flex items-center justify-center rounded-full ${haupt ? 'h-[4.250rem] w-[4.250rem] bg-text text-grund' : 'h-14 w-14 bg-erhoben hover:bg-linie'}`}
    >
      <Symbol name={symbol} gefuellt={symbol === 'play'} className={haupt ? 'h-8 w-8' : 'h-7 w-7'} />
    </button>
  );
}

function Kopf({ sender, children }: { sender: Channel; children?: ReactNode }) {
  const { jetzt, danach } = useProgramm(sender);
  return (
    <div className="flex items-center gap-4">
      <PlayerKnopf symbol="zurueck" text="Zurück" onClick={() => zurueck()} />
      <SenderLogo sender={sender} className="h-14 w-[5.600rem]" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <h1 className="truncate text-2xl font-extrabold tracking-tight">{sender.name}</h1>
          <span className="max-md:hidden">
            <SenderBadges sender={sender} />
          </span>
        </div>
        <p className="truncate text-leise">
          {jetzt ? `Jetzt: ${jetzt.titel}` : sender.group.split(';').join(', ')}
          {danach && <span className="max-md:hidden">, danach: {danach.titel}</span>}
        </p>
      </div>
      {children}
    </div>
  );
}

function EmbedPlayer({ sender }: { sender: Channel }) {
  const info = embedInfo(sender.url, location.hostname);
  useEffect(() => {
    merkeGesehen(sender);
    setzeSpielt(sender);
    return () => setzeSpielt(null);
  }, [sender]);
  if (!info) return null;
  return (
    <div data-ebene="player" data-sender={sender.id} className="rand-sicher fixed inset-0 z-10 flex flex-col gap-4 bg-grund">
      <Kopf sender={sender}>
        <a href={sender.url} target="_blank" rel="noreferrer" className="knopf max-md:hidden">
          Auf {info.dienst} öffnen
        </a>
        <FavoritKnopf sender={sender} className="balken h-14 w-14 rounded-full bg-erhoben" />
      </Kopf>
      {info.embedUrl ? (
        <iframe
          src={info.embedUrl}
          title={`${sender.name} auf ${info.dienst}`}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          className="min-h-0 w-full flex-1 rounded-xl bg-black"
        />
      ) : (
        <div className="flex flex-1 flex-col items-start justify-center gap-3">
          <h2 className="text-2xl font-bold">Läuft nur direkt auf {info.dienst}</h2>
          <p className="max-w-prose text-leise">Diese Adresse verrät keine Video-Kennung und lässt sich deshalb nicht hier einbetten.</p>
        </div>
      )}
      <a href={sender.url} target="_blank" rel="noreferrer" className={`knopf self-start ${info.embedUrl ? 'md:hidden' : ''}`}>
        Auf {info.dienst} öffnen
      </a>
    </div>
  );
}

function FehlerAnzeige({ grund, ueberProxy, starte }: { grund: FehlerArt; ueberProxy: boolean; starte: (proxy?: boolean) => void }) {
  const knopf = useRef<HTMLButtonElement>(null);
  useEffect(() => knopf.current?.focus(), []);
  const { titel, text } = FEHLERTEXT[grund];
  return (
    <div role="alert" className="max-w-xl rounded-2xl bg-flaeche p-6">
      <h2 className="text-2xl font-bold">{titel}</h2>
      <p className="mt-2 text-leise">{text}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {grund !== 'protokoll' && (
          <button ref={knopf} type="button" className="knopf knopf-haupt" onClick={() => starte()}>
            Erneut versuchen
          </button>
        )}
        {grund !== 'protokoll' &&
          grund !== 'offline' &&
          (ueberProxy ? (
            <button type="button" className="knopf" onClick={() => starte(false)}>
              Ohne Proxy versuchen
            </button>
          ) : (
            <button type="button" className="knopf" onClick={() => starte(true)}>
              Über Proxy erneut versuchen
            </button>
          ))}
        <button ref={grund === 'protokoll' ? knopf : undefined} type="button" className="knopf" onClick={() => zurueck()}>
          Anderen Sender wählen
        </button>
      </div>
      {grund !== 'protokoll' && !ueberProxy && (
        <p className="mt-4 text-sm text-leise">Der Proxy {hostVon(proxyVorlage())} ist ein fremder Dienst und sieht die Adresse des Senders.</p>
      )}
    </div>
  );
}

function VideoPlayer({ sender }: { sender: Channel }) {
  const rahmen = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { phase, starte, wechsle, ueberProxy } = useStream(sender, video);
  const vollbild = useVollbild(rahmen, video);
  const [stumm, setStumm] = useState(false);
  const [aktivitaet, setAktivitaet] = useState(0);
  const [ruhig, setRuhig] = useState(false);
  const spielt = phase.art === 'spielt';
  const overlay = !spielt || !ruhig;

  const zeige = useCallback(() => {
    setRuhig(false);
    setAktivitaet((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!spielt) return;
    const uhr = setTimeout(() => setRuhig(true), OVERLAY_MS);
    return () => clearTimeout(uhr);
  }, [spielt, aktivitaet]);

  const schalteTon = useCallback(() => {
    if (video.current) video.current.muted = !video.current.muted;
  }, []);

  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      const versteckt = !overlay;
      zeige();
      const aktionen: Record<string, () => void> = {
        MediaPlayPause: wechsle,
        MediaPlay: wechsle,
        MediaPause: wechsle,
        k: wechsle,
        m: schalteTon,
        f: vollbild.schalte,
      };
      const aktion = aktionen[e.key];
      if (aktion) {
        e.preventDefault();
        e.stopPropagation();
        aktion();
      } else if (versteckt && (e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ')) {
        // Der erste Tastendruck holt nur das Overlay, damit niemand blind etwas auslöst.
        e.preventDefault();
        e.stopPropagation();
      }
    };
    addEventListener('keydown', taste, true);
    return () => removeEventListener('keydown', taste, true);
  }, [overlay, schalteTon, vollbild.schalte, wechsle, zeige]);

  return (
    <div
      ref={rahmen}
      data-ebene="player"
      data-sender={sender.id}
      className={`fixed inset-0 z-10 bg-black ${overlay ? '' : 'cursor-none'}`}
      onPointerMove={zeige}
      onPointerDown={zeige}
    >
      <video
        ref={video}
        playsInline
        className="h-full w-full object-contain"
        aria-label={sender.name}
        onVolumeChange={(e) => setStumm(e.currentTarget.muted)}
        onDoubleClick={vollbild.schalte}
      />
      <div
        className={`rand-sicher absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/80 via-transparent to-black/80 transition-opacity duration-300 ${overlay ? '' : 'opacity-0'} pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto`}
      >
        <Kopf sender={sender} />
        <div className="flex justify-center self-center">
          {phase.art === 'laedt' && (
            <p role="status" className="flex items-center gap-3 rounded-full bg-flaeche px-5 py-3 font-semibold">
              <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-[3px] border-linie border-t-cyan" />
              {ueberProxy ? 'Lädt über Proxy …' : 'Sender wird geladen …'}
            </p>
          )}
          {phase.art === 'fehler' && <FehlerAnzeige grund={phase.grund} ueberProxy={ueberProxy} starte={starte} />}
        </div>
        <div className={`flex items-center gap-4 ${phase.art === 'fehler' ? 'invisible' : ''}`}>
          <PlayerKnopf
            haupt
            symbol={phase.art === 'spielt' || phase.art === 'laedt' ? 'pause' : 'play'}
            text={phase.art === 'spielt' || phase.art === 'laedt' ? 'Pause' : 'Abspielen'}
            onClick={wechsle}
          />
          <PlayerKnopf symbol={stumm ? 'stumm' : 'ton'} text={stumm ? 'Ton an' : 'Stumm'} onClick={schalteTon} />
          <FavoritKnopf sender={sender} className="balken h-14 w-14 rounded-full bg-erhoben hover:bg-linie" />
          {!istNativ && (
            <PlayerKnopf
              symbol={vollbild.an ? 'fenster' : 'vollbild'}
              text={vollbild.an ? 'Vollbild beenden' : 'Vollbild'}
              onClick={vollbild.schalte}
            />
          )}
          {stumm && spielt && <span className="font-semibold">Ton ist aus</span>}
        </div>
      </div>
    </div>
  );
}

export function Player({ sender }: { sender: Channel }) {
  // Beim Öffnen festhalten: Statusänderungen in der Liste dürfen den Stream nicht neu starten.
  const [fest] = useState(sender);
  const tv = useApp((z) => z.tv);
  useEffect(() => {
    document.querySelector<HTMLElement>(tv ? '[data-ebene="player"] [data-start]' : '[data-ebene="player"] button')?.focus();
  }, [tv]);
  return streamTyp(fest.url) === 'embed' ? <EmbedPlayer sender={fest} /> : <VideoPlayer sender={fest} />;
}
