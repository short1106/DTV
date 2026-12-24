import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SenderLogo } from '../komponenten/SenderLogo';
import { Symbol } from '../komponenten/Symbol';
import { geheZu } from '../lib/navigation';
import { FEHLERTEXT, type FehlerArt } from '../lib/netz';
import { nurRadio, radioQuellenIds } from '../lib/radio';
import { starteWiedergabe } from '../lib/wiedergabe';
import { lies, merkeGesehen, proxyBasis, useApp } from '../store';
import type { Channel } from '../types';

type Phase = { art: 'bereit' | 'laedt' | 'spielt' | 'pause' } | { art: 'fehler'; grund: FehlerArt };

/** Tanzende Balken, solange der Sender läuft. */
function Pegel({ an }: { an: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-6 items-end gap-[3px]">
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full bg-akzent ${an ? 'animate-pulse' : ''}`}
          style={{ height: an ? `${[60, 100, 40, 85, 55][i] ?? 60}%` : '20%', animationDelay: `${i * 120}ms`, animationDuration: '900ms' }}
        />
      ))}
    </span>
  );
}

function RadioKachel({ sender, an, nr, onClick }: { sender: Channel; an: boolean; nr: number; onClick: () => void }) {
  return (
    <button
      type="button"
      data-sender={sender.id}
      data-start={nr === 1 || undefined}
      aria-current={an}
      onClick={onClick}
      className={`balken rein flex items-center gap-3 rounded-2xl p-2.5 text-left ${an ? 'bg-akzent text-grund' : 'bg-erhoben hover:bg-linie'}`}
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-grund">
        <SenderLogo sender={sender} rand="14%" className="h-full w-full" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold leading-tight">{sender.name}</span>
        <span className={`block truncate text-xs ${an ? 'text-grund/70' : 'text-leise'}`}>{sender.group.split(';')[0] || 'Radio'}</span>
      </span>
      {an && <Pegel an />}
    </button>
  );
}

/** Bakelit-Drehknopf im alten Radio-Stil. */
function Drehknopf({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-14 w-14 place-items-center rounded-full text-amber-100 ring-2 ring-black/50 transition-transform active:scale-95"
      style={{ background: 'radial-gradient(circle at 35% 30%, #4a4a4a, #161616 65%)', boxShadow: '0 3px 6px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.15)' }}
    >
      {children}
    </button>
  );
}

export function Radio() {
  const alle = useApp((z) => z.sender);
  const quellen = useApp((z) => z.quellen);
  const liste = useMemo(() => nurRadio(alle, radioQuellenIds(quellen)), [alle, quellen]);

  const [aktivId, setAktivId] = useState<string | null>(null);
  const aktiv = useMemo(() => liste.find((s) => s.id === aktivId) ?? liste[0] ?? null, [liste, aktivId]);
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>({ art: 'bereit' });
  const [lauf, setLauf] = useState(0);
  const [stumm, setStumm] = useState(false);

  // Wiedergabe startet erst, wenn der Nutzer einen Sender wählt oder auf Abspielen tippt.
  useEffect(() => {
    const v = video.current;
    if (!v || !aktiv || lauf === 0) return;
    let vorbei = false;
    let stoppe: (() => void) | null = null;
    setPhase({ art: 'laedt' });
    const beiSpiel = (): void => {
      if (vorbei) return;
      setPhase({ art: 'spielt' });
      merkeGesehen(aktiv);
    };
    const beiPause = (): void => {
      if (!vorbei && !v.ended) setPhase((p) => (p.art === 'fehler' ? p : { art: 'pause' }));
    };
    const beiWarten = (): void => {
      if (!vorbei && !v.paused) setPhase({ art: 'laedt' });
    };
    const beiBereit = (): void => {
      v.play().catch((e: unknown) => {
        if (!vorbei && e instanceof DOMException && e.name === 'NotAllowedError') setPhase({ art: 'pause' });
      });
    };
    v.addEventListener('playing', beiSpiel);
    v.addEventListener('pause', beiPause);
    v.addEventListener('waiting', beiWarten);
    v.addEventListener('canplay', beiBereit, { once: true });

    stoppe = starteWiedergabe(v, aktiv.url, {
      proxyBasis: proxyBasis() || null,
      proxyErzwingen: lies().einstellungen.proxyAktiv,
      qualitaet: lies().einstellungen.bevorzugteQualitaet,
      beiFehler: (grund) => {
        if (!vorbei) setPhase({ art: 'fehler', grund });
      },
    });

    return () => {
      vorbei = true;
      v.removeEventListener('playing', beiSpiel);
      v.removeEventListener('pause', beiPause);
      v.removeEventListener('waiting', beiWarten);
      v.removeEventListener('canplay', beiBereit);
      stoppe?.();
    };
  }, [aktiv, lauf]);

  const waehle = useCallback((id: string) => {
    setAktivId(id);
    setLauf((l) => l + 1);
  }, []);

  const umschalten = useCallback(
    (richtung: 1 | -1) => {
      if (!aktiv || liste.length < 2) return;
      const i = liste.findIndex((s) => s.id === aktiv.id);
      const nst = liste[(i + richtung + liste.length) % liste.length];
      if (nst) waehle(nst.id);
    },
    [aktiv, liste, waehle],
  );

  const spielePause = useCallback(() => {
    const v = video.current;
    if (!v || !aktiv) return;
    if (phase.art === 'spielt') v.pause();
    else if (lauf > 0 && v.paused && v.readyState > 2) void v.play().catch(() => setLauf((l) => l + 1));
    else setLauf((l) => l + 1);
  }, [aktiv, phase.art, lauf]);

  const schalteTon = useCallback(() => {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    setStumm(v.muted);
  }, []);

  if (liste.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-3xl bg-erhoben">
          <Symbol name="radio" className="h-10 w-10" />
        </span>
        <h1 className="text-3xl font-extrabold">Noch keine Radiosender</h1>
        <p className="max-w-md text-leise">Füge unter Quellen eine Radio-Liste hinzu (z. B. „Radio Deutschland") – dann erscheinen die Sender hier.</p>
        <button type="button" className="knopf knopf-haupt" onClick={() => geheZu('quellen')}>
          Zu den Quellen
        </button>
      </div>
    );
  }

  const laeuft = phase.art === 'spielt';
  const an = phase.art === 'spielt' || phase.art === 'laedt';
  const idx = Math.max(0, liste.findIndex((s) => s.id === aktiv?.id));
  const pos = liste.length > 1 ? (idx / (liste.length - 1)) * 100 : 50;
  return (
    <div className="flex h-full flex-col gap-4 md:flex-row md:gap-6">
      <video ref={video} playsInline className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden="true" onVolumeChange={(e) => setStumm(e.currentTarget.muted)} />

      {/* Altes Radio aus Holz */}
      <section data-gruppe aria-label="Wiedergabe" className="shrink-0 md:w-[25rem]">
        <div className="rounded-[1.7rem] p-4 shadow-[0_18px_45px_rgba(0,0,0,0.55)] ring-1 ring-black/40" style={{ background: 'linear-gradient(165deg,#8a5a2c 0%,#5c3718 55%,#3e2410 100%)' }}>
          <div className="rounded-[1.3rem] p-4" style={{ background: 'linear-gradient(160deg,#6b4423,#45290f)', boxShadow: 'inset 0 1px 0 rgba(255,220,170,.25), inset 0 0 30px rgba(0,0,0,.45)' }}>
            <p className="mb-3 text-center font-titel text-xs font-extrabold tracking-[0.35em] text-amber-200/80">DULIDAN · UKW</p>
            <div className="flex gap-3">
              {/* Lautsprechergitter mit magischem Auge */}
              <div
                aria-hidden="true"
                className="relative h-[8.5rem] w-[7rem] shrink-0 overflow-hidden rounded-xl ring-1 ring-black/40"
                style={{ background: '#caa36e', backgroundImage: 'radial-gradient(circle, rgba(60,35,10,.65) 1.3px, transparent 1.8px)', backgroundSize: '9px 9px' }}
              >
                <span
                  className={`absolute bottom-2 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full ${laeuft ? 'animate-pulse' : ''}`}
                  style={{ background: laeuft ? 'radial-gradient(circle,#9dff6a,#1c5a12)' : 'radial-gradient(circle,#2f4a28,#132110)', boxShadow: laeuft ? '0 0 10px #7dff4a' : 'none' }}
                />
              </div>
              {/* Beleuchtete Skala */}
              <div className="relative flex-1 overflow-hidden rounded-xl p-3 ring-1 ring-black/50" style={{ background: 'linear-gradient(180deg,#223018,#16210f)', boxShadow: 'inset 0 0 24px rgba(0,0,0,.6)' }}>
                <h1 className="truncate font-titel text-xl font-extrabold text-amber-100" style={{ textShadow: '0 0 8px rgba(190,255,120,.5)' }}>
                  {aktiv?.name ?? 'Radio'}
                </h1>
                <p className="mt-0.5 truncate text-xs text-amber-200/60">
                  {phase.art === 'laedt' ? 'verbindet …' : phase.art === 'fehler' ? FEHLERTEXT[phase.grund].titel : aktiv?.group.split(';')[0] || 'Radio'}
                </p>
                <div className="relative mt-5 h-8">
                  <div className="absolute inset-x-0 top-3 h-px bg-amber-200/30" />
                  {Array.from({ length: 21 }).map((_, i) => (
                    <span key={i} className="absolute top-1 w-px bg-amber-200/40" style={{ left: `${(i / 20) * 100}%`, height: i % 5 === 0 ? '14px' : '7px' }} />
                  ))}
                  <span className="absolute -top-1 h-11 w-[3px] -translate-x-1/2 rounded-full bg-red-500 transition-all duration-500" style={{ left: `${pos}%`, boxShadow: '0 0 8px rgba(255,60,60,.85)' }} />
                </div>
                <div className="mt-1 flex justify-between text-[0.6rem] text-amber-200/40">
                  <span>88</span>
                  <span>98</span>
                  <span>108 MHz</span>
                </div>
              </div>
            </div>
            {/* Drehknöpfe */}
            <div className="mt-4 flex items-center justify-center gap-4">
              <Drehknopf label="Voriger Sender" onClick={() => umschalten(-1)}>
                <Symbol name="zurueck" className="h-5 w-5" />
              </Drehknopf>
              <button
                type="button"
                data-start
                aria-label={an ? 'Pause' : 'Abspielen'}
                onClick={spielePause}
                className="grid h-[4.2rem] w-[4.2rem] place-items-center rounded-full text-[#4a2a10] ring-2 ring-black/50 transition-transform active:scale-95"
                style={{ background: 'radial-gradient(circle at 35% 30%, #ffd98a, #c98a2e 60%, #7a4f16)' }}
              >
                <Symbol name={an ? 'pause' : 'play'} gefuellt={!an} className="h-8 w-8" />
              </button>
              <Drehknopf label="Nächster Sender" onClick={() => umschalten(1)}>
                <span className="rotate-180">
                  <Symbol name="zurueck" className="h-5 w-5" />
                </span>
              </Drehknopf>
              <Drehknopf label={stumm ? 'Ton an' : 'Stumm'} onClick={schalteTon}>
                <Symbol name={stumm ? 'stumm' : 'ton'} className="h-5 w-5" />
              </Drehknopf>
            </div>
          </div>
        </div>
      </section>

      {/* Senderliste zum Durchschalten */}
      <section data-gruppe aria-label="Radiosender" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {liste.map((s, i) => (
            <RadioKachel key={s.id} sender={s} nr={i + 1} an={aktiv?.id === s.id} onClick={() => waehle(s.id)} />
          ))}
        </div>
      </section>
    </div>
  );
}
