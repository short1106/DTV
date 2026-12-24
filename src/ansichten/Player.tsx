import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Kennung, Raumlicht, Rauschen } from '../komponenten/Bild';
import { SenderLogo } from '../komponenten/SenderLogo';
import { FavoritKnopf, SenderBadges, useJetzt, useProgramm } from '../komponenten/SenderTeile';
import { Symbol, type SymbolName } from '../komponenten/Symbol';
import { UebersetzerOverlay, UebersetzerPanel, useUebersetzer } from '../komponenten/Uebersetzer';
import { istNativ } from '../lib/nativ';
import { zappe, zurueck } from '../lib/navigation';
import { FEHLERTEXT, type FehlerArt, lohntRetry } from '../lib/netz';
import { statusAusFehler } from '../lib/pruefung';
import { useLogo } from '../lib/logos';
import { fortschritt, nachbar, zappListe } from '../lib/programmplan';
import { uhrzeit } from '../lib/text';
import { embedInfo, hostVon, streamTyp } from '../lib/url';
import { starteWiedergabe } from '../lib/wiedergabe';
import { ladeQuelle, lies, meldeSenderStatus, merkeGesehen, proxyBasis, setzeEinstellungen, setzeSpielt, useApp } from '../store';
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
      // Abgelaufener Zugang: die Quelle neu laden, damit „Erneut versuchen“ frische Adressen hat.
      if (grund === 'token_expired') void ladeQuelle(sender.quelleId, { still: true });
    };
    const schaerfe = (): void => {
      haenger ??= setTimeout(() => scheitere('timeout'), HAENGER_MS);
    };
    const beginne = (): void => {
      versuch++;
      setPhase({ art: 'laedt' });
      schaerfe();
      stoppe = starteWiedergabe(v, sender.url, {
        proxyBasis: proxyBasis() || null,
        proxyErzwingen: lauf.proxy,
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

const HOCHKANT = matchMedia('(max-aspect-ratio: 11/10)');
const useHochkant = (): boolean =>
  useSyncExternalStore(
    (fn) => {
      HOCHKANT.addEventListener('change', fn);
      return () => HOCHKANT.removeEventListener('change', fn);
    },
    () => HOCHKANT.matches,
  );

const ZAPPTASTEN: Record<string, number> = { ChannelUp: 1, ChannelDown: -1, PageUp: 1, PageDown: -1, MediaTrackNext: 1, MediaTrackPrevious: -1 };

function PlayerKnopf({ symbol, text, onClick, haupt }: { symbol: SymbolName; text: string; onClick: () => void; haupt?: boolean }) {
  return (
    <button
      type="button"
      aria-label={text}
      title={text}
      data-start={haupt || undefined}
      onClick={onClick}
      className={`balken flex items-center justify-center rounded-full h-[3.25rem] w-[3.25rem] shrink-0 ${haupt ? 'bg-akzent text-grund' : 'bg-erhoben hover:bg-linie'}`}
    >
      <Symbol name={symbol} gefuellt={symbol === 'play'} className="h-7 w-7" />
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
          <h1 className="truncate text-3xl font-extrabold">{sender.name}</h1>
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
    <div className="rand-sicher flex h-full flex-col gap-4">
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
          <h2 className="text-3xl font-extrabold">Läuft nur direkt auf {info.dienst}</h2>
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
    <div role="alert" className="max-w-xl rounded-3xl bg-flaeche p-6">
      <h2 className="text-3xl font-extrabold">{titel}</h2>
      <p className="mt-2 text-leise">{text}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {grund !== 'protokoll' && (
          <button ref={knopf} type="button" className="knopf knopf-haupt" onClick={() => starte()}>
            Erneut versuchen
          </button>
        )}
        {grund !== 'protokoll' &&
          grund !== 'offline' &&
          proxyBasis() !== '' &&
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
      {grund !== 'protokoll' && proxyBasis() !== '' && !ueberProxy && (
        <p className="mt-4 text-sm text-leise">Der Proxy {hostVon(proxyBasis())} leitet den Stream um und sieht dessen Adresse.</p>
      )}
      {grund !== 'protokoll' && grund !== 'offline' && proxyBasis() === '' && (
        <p className="mt-4 text-sm text-leise">Tipp: Richte unter Einstellungen einen Stream-Proxy ein, dann klappen gesperrte Sender meist automatisch.</p>
      )}
    </div>
  );
}

function Sendungsinfo({ sender }: { sender: Channel }) {
  const { jetzt, danach } = useProgramm(sender);
  const zeit = useJetzt();
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-4">
        <SenderLogo sender={sender} className="aufploppen h-14 w-20 rounded-xl md:h-16 md:w-24" />
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-2 break-words text-2xl font-extrabold leading-none md:text-4xl">{jetzt?.titel ?? sender.name}</h1>
          <p className="mt-1.5 truncate text-leise">
            {jetzt ? sender.name : sender.group.split(';').join(', ')}
            {danach && `, danach ${danach.titel}`}
          </p>
        </div>
      </div>
      {jetzt && (
        <div className="mt-3 flex items-center gap-3 font-medium tabular-nums">
          <span>{uhrzeit(jetzt.start)}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
            <span className="block h-full bg-text" style={{ width: `${fortschritt(jetzt, zeit)}%` }} />
          </span>
          <span>{uhrzeit(jetzt.ende)}</span>
        </div>
      )}
    </div>
  );
}

function RadKnopf({ sender, nr, abstand, winkel }: { sender: Channel; nr: number; abstand: number; winkel: number }) {
  const hatLogo = useLogo(sender).stand !== null;
  const an = abstand === 0;
  // Oben und unten ist wenig Platz, da sagt das Logo mehr als ein abgeschnittener Name.
  const nurLogo = hatLogo && Math.abs(abstand) === 2;
  const x = Math.cos(winkel) * 51.7;
  return (
    <button
      type="button"
      data-sender={sender.id}
      data-rad={an || undefined}
      aria-current={an}
      aria-label={sender.name}
      onClick={() => !an && zappe(sender.id)}
      className={`balken absolute flex h-[3rem] -translate-y-1/2 items-center gap-2 rounded-full px-4 font-bold [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:text-sm ${an ? 'bg-akzent text-grund' : 'hover:bg-erhoben'}`}
      style={{ left: `calc(100% - ${x.toFixed(1)}vh)`, maxWidth: `min(44vh, calc(${x.toFixed(1)}vh - 4vw))`, top: `${(50 + Math.sin(winkel) * 51.7).toFixed(1)}%` }}
    >
      <span className="font-titel text-2xl font-extrabold tabular-nums">{String(nr).padStart(2, '0')}</span>
      {hatLogo && <SenderLogo sender={sender} className={`${nurLogo ? 'h-9 w-16' : 'h-8 w-12'} rounded-lg`} />}
      {!nurLogo && <span className="truncate">{sender.name}</span>}
    </button>
  );
}

/** Großes Rad am rechten Rand. Maße in vh, damit es auf jedem Bildschirm gleich weit hereinragt. */
function Senderrad({ sender, liste, dreh }: { sender: Channel; liste: readonly Channel[]; dreh: number }) {
  const mitte = liste.findIndex((s) => s.id === sender.id);
  if (liste.length < 2 || mitte < 0) return null;
  const weit = Math.min(2, Math.floor((liste.length - 1) / 2));
  const abstaende = liste.length === 2 ? [0, 1] : Array.from({ length: weit * 2 + 1 }, (_, i) => i - weit);
  return (
    <div role="group" aria-label="Sender wählen" data-gruppe className="rad-rein absolute inset-0" style={{ '--dreh': `${dreh * 24}deg` } as React.CSSProperties}>
      <span aria-hidden="true" className="absolute -right-[57vh] -top-[8vh] h-[116vh] w-[116vh] rounded-full bg-grund" />
      <svg
        viewBox="0 0 840 840"
        aria-hidden="true"
        className="absolute -right-[57vh] -top-[8vh] h-[116vh] w-[116vh]"
        style={{ transform: `rotate(${mitte * -24}deg)` }}
      >
        <circle cx="420" cy="420" r="398" fill="none" stroke="#5b3a8a" strokeWidth="20" strokeDasharray="4 37.67" strokeDashoffset="2" />
      </svg>
      <span aria-hidden="true" className="absolute -right-[24vh] top-[29vh] h-[42vh] w-[42vh] rounded-full bg-platte" />
      {abstaende.map((n) => {
        const s = nachbar(liste, sender.id, n);
        if (!s) return null;
        const winkel = (n * 24 * Math.PI) / 180;
        const nr = ((mitte + n + liste.length) % liste.length) + 1;
        return (
          <RadKnopf key={s.id} sender={s} nr={nr} abstand={n} winkel={winkel} />
        );
      })}
    </div>
  );
}

/** Wählscheibe fürs Handy: zwölf Sender auf einmal, bei längeren Listen die Zwölf rund um den aktuellen. */
function Waehlscheibe({ sender, liste }: { sender: Channel; liste: readonly Channel[] }) {
  const mitte = liste.findIndex((s) => s.id === sender.id);
  if (liste.length < 2 || mitte < 0) return null;
  const beginn = Math.floor(mitte / 12) * 12;
  const weiter = nachbar(liste, sender.id, 1);
  return (
    <div role="group" aria-label="Sender wählen" className="relative h-[min(84vw,31vh)] w-[min(84vw,31vh)] shrink-0 rounded-full bg-platte text-grund">
      {liste.slice(beginn, beginn + 12).map((s, i) => {
        const winkel = (i * Math.PI) / 6;
        const an = s.id === sender.id;
        return (
          <button
            key={s.id}
            type="button"
            data-sender={s.id}
            data-rad={an || undefined}
            aria-current={an}
            aria-label={s.name}
            onClick={() => !an && zappe(s.id)}
            className={`absolute flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-titel text-xl font-extrabold tabular-nums ${an ? 'bg-akzent' : ''}`}
            style={{ left: `${50 + Math.sin(winkel) * 40}%`, top: `${50 - Math.cos(winkel) * 40}%` }}
          >
            {beginn + i + 1}
          </button>
        );
      })}
      <button
        type="button"
        aria-label={weiter ? `Weiter zu ${weiter.name}` : 'Nächster Sender'}
        onClick={() => weiter && zappe(weiter.id)}
        className="absolute inset-[21%] rounded-full bg-[#17101f]"
      >
        <span aria-hidden="true" className="absolute inset-0" style={{ transform: `rotate(${(mitte - beginn) * 30}deg)` }}>
          <span className="absolute left-[47%] top-[7%] h-[24%] w-[6%] rounded-full bg-akzent" />
        </span>
      </button>
    </div>
  );
}

interface VideoProps {
  sender: Channel;
  /** Richtung des letzten Umschaltens: 1 vor, -1 zurück, 0 frisch geöffnet */
  dreh: number;
  liste: readonly Channel[];
  video: React.RefObject<HTMLVideoElement>;
  vollbild: { an: boolean; schalte: () => void };
}

function VideoPlayer({ sender, dreh, liste, video, vollbild }: VideoProps) {
  const { phase, starte, wechsle, ueberProxy } = useStream(sender, video);
  const hochkant = useHochkant() && !vollbild.an;
  const [stumm, setStumm] = useState(false);
  const [aktivitaet, setAktivitaet] = useState(0);
  const [ruhig, setRuhig] = useState(false);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  useEffect(() => setVideoEl(video.current), [video]);
  const uModus = useApp((z) => z.einstellungen.uebersetzerModus);
  const uSprache = useApp((z) => z.einstellungen.uebersetzerSprache);
  const uVersatz = useApp((z) => z.einstellungen.uebersetzerVersatz);
  const ueb = useUebersetzer(videoEl, uModus, uSprache, uVersatz);
  const [panelOffen, setPanelOffen] = useState(false);
  const spielt = phase.art === 'spielt';
  const overlay = hochkant || !spielt || !ruhig;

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
  }, [video]);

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

  // Bis das erste Bild da ist, steht die Senderkennung auf dem Schirm; ohne Empfang rauscht es.
  const [hatBild, setHatBild] = useState(false);
  const an = phase.art === 'spielt' || phase.art === 'laedt';
  const knoepfe = (
    <>
      <PlayerKnopf haupt symbol={an ? 'pause' : 'play'} text={an ? 'Pause' : 'Abspielen'} onClick={wechsle} />
      <PlayerKnopf symbol={stumm ? 'stumm' : 'ton'} text={stumm ? 'Ton an' : 'Stumm'} onClick={schalteTon} />
      <PlayerKnopf symbol="uebersetzer" text={uModus === 'aus' ? 'Übersetzen' : 'Übersetzung an'} onClick={() => setPanelOffen((o) => !o)} />
      <FavoritKnopf sender={sender} className="balken h-[3.25rem] w-[3.25rem] shrink-0 rounded-full bg-erhoben hover:bg-linie" />
      {!istNativ && (
        <PlayerKnopf
          symbol={vollbild.an ? 'fenster' : 'vollbild'}
          text={vollbild.an ? 'Vollbild beenden' : 'Vollbild'}
          onClick={vollbild.schalte}
        />
      )}
      {stumm && spielt && <span className="font-semibold">Ton ist aus</span>}
    </>
  );
  const laden = phase.art === 'laedt' && (
    <p role="status" className="flex items-center gap-3 rounded-full bg-flaeche px-5 py-3 font-semibold">
      <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-[3px] border-linie border-t-akzent" />
      {ueberProxy ? 'Lädt über Proxy …' : 'Sender wird geladen …'}
    </p>
  );
  const fehler = phase.art === 'fehler' && <FehlerAnzeige grund={phase.grund} ueberProxy={ueberProxy} starte={starte} />;

  // Das <video> bleibt in beiden Anordnungen dasselbe Element, damit Drehen den Stream nicht neu startet.
  return (
    <div
      className={hochkant ? 'rand-sicher relative isolate flex h-full flex-col items-center gap-3 overflow-y-auto' : `relative h-full bg-black ${overlay ? '' : 'cursor-none'}`}
      onPointerMove={zeige}
      onPointerDown={zeige}
    >
      <div className={hochkant ? 'order-1 w-full shrink-0 rounded-[2.2rem] bg-grund p-2' : 'absolute inset-0'}>
        <div className={hochkant ? 'relative flex h-[min(56vw,45vh)] items-center justify-center overflow-hidden rounded-[1.8rem] bg-black' : 'h-full w-full'}>
          <video
            ref={video}
            playsInline
            className="h-full w-full object-contain"
            aria-label={sender.name}
            onPlaying={() => setHatBild(true)}
            onVolumeChange={(e) => setStumm(e.currentTarget.muted)}
            onDoubleClick={vollbild.schalte}
          />
          {phase.art === 'fehler' ? (
            <Rauschen className="opacity-20" />
          ) : (
            !hatBild && (
              <span aria-hidden="true" className="absolute inset-0 text-[0.8vw]">
                <Kennung sender={sender} />
              </span>
            )
          )}
          {hochkant && laden && <div className="absolute">{laden}</div>}
        </div>
      </div>
      {hochkant ? (
        <>
          <Raumlicht sender={sender} />
          {/* Liegt auf dem Bildschirm, damit darunter Platz für die Wählscheibe bleibt. */}
          <div className="rand-sicher pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between [&_button]:pointer-events-auto">
            <PlayerKnopf symbol="zurueck" text="Zurück" onClick={() => zurueck()} />
            <SenderBadges sender={sender} />
          </div>
          <div className="order-2 w-full shrink-0">{fehler || <Sendungsinfo sender={sender} />}</div>
          {!fehler && <div className="order-3 flex w-full shrink-0 items-center gap-3">{knoepfe}</div>}
          <div className="order-4 my-auto">
            <Waehlscheibe sender={sender} liste={liste} />
          </div>
        </>
      ) : (
        <div
          className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300 ${overlay ? '' : 'opacity-0'} [&_a]:pointer-events-auto [&_button]:pointer-events-auto`}
        >
          <div className="rand-sicher absolute inset-0 flex flex-col items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <PlayerKnopf symbol="zurueck" text="Zurück" onClick={() => zurueck()} />
              <SenderBadges sender={sender} />
            </div>
            {laden}
            {fehler || (
              <section aria-label="Wiedergabe" className="rein flex w-[52vw] max-w-[44rem] flex-col gap-4 rounded-[2rem] bg-grund p-5 md:p-7">
                <Sendungsinfo sender={sender} />
                <div className="flex items-center gap-3">{knoepfe}</div>
              </section>
            )}
          </div>
          <Senderrad sender={sender} liste={liste} dreh={dreh} />
        </div>
      )}
      <UebersetzerOverlay stand={ueb} modus={uModus} />
      {panelOffen && (
        <UebersetzerPanel
          modus={uModus}
          sprache={uSprache}
          status={ueb.status}
          meldung={ueb.meldung}
          proxyDa={proxyBasis() !== ''}
          versatz={uVersatz}
          setzeModus={(m) => setzeEinstellungen({ uebersetzerModus: m })}
          setzeSprache={(c) => setzeEinstellungen({ uebersetzerSprache: c })}
          setzeVersatz={(v) => setzeEinstellungen({ uebersetzerVersatz: v })}
          schliesse={() => setPanelOffen(false)}
        />
      )}
    </div>
  );
}

function Inhalt(props: VideoProps) {
  // Beim Öffnen festhalten: Statusänderungen in der Liste dürfen den Stream nicht neu starten.
  const [fest] = useState(props.sender);
  return streamTyp(fest.url) === 'embed' ? <EmbedPlayer sender={fest} /> : <VideoPlayer {...props} sender={fest} />;
}

export function Player({ sender }: { sender: Channel }) {
  const rahmen = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const vollbild = useVollbild(rahmen, video);
  const tv = useApp((z) => z.tv);
  const favoriten = useApp((z) => z.favoriten);
  const alle = useApp((z) => z.sender);
  const liste = useMemo(
    () =>
      zappListe(
        sender,
        favoriten.map((f) => f.sender),
        alle,
      ),
    [alle, favoriten, sender],
  );

  // Merkt sich den Vorgänger, damit sich das Rad in die richtige Richtung weiterdreht.
  const [weg, setWeg] = useState({ id: sender.id, dreh: 0 });
  if (weg.id !== sender.id) {
    const [von, nach] = [weg.id, sender.id].map((id) => liste.findIndex((s) => s.id === id)) as [number, number];
    const schritt = von < 0 || nach < 0 ? 0 : nach - von;
    setWeg({ id: sender.id, dreh: Math.abs(schritt) > liste.length / 2 ? -Math.sign(schritt) : Math.sign(schritt) });
  }

  const gezappt = useRef(false);
  useEffect(() => {
    // Nach dem Umschalten bleibt der Fokus am Rad, sonst liegt er auf der Wiedergabe.
    const start = tv ? '[data-ebene="player"] [data-start]' : '[data-ebene="player"] button';
    const ziel = (gezappt.current && document.querySelector<HTMLElement>('[data-ebene="player"] [data-rad]')) || document.querySelector<HTMLElement>(start);
    ziel?.focus({ preventScroll: true });
    gezappt.current = true;
  }, [tv, sender.id]);

  useEffect(() => {
    const taste = (e: KeyboardEvent): void => {
      const schritt = ZAPPTASTEN[e.key];
      if (!schritt || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      const ziel = nachbar(liste, sender.id, schritt);
      if (ziel) zappe(ziel.id);
    };
    addEventListener('keydown', taste);
    return () => removeEventListener('keydown', taste);
  }, [liste, sender.id]);

  // Der Rahmen überlebt das Umschalten, damit Vollbild an bleibt.
  return (
    <div ref={rahmen} data-ebene="player" data-sender={sender.id} className="fixed inset-0 z-10 bg-grund">
      <Inhalt key={sender.id} sender={sender} dreh={weg.dreh} liste={liste} video={video} vollbild={vollbild} />
    </div>
  );
}
