import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  return (
    <div className="flex h-full flex-col gap-4 md:flex-row md:gap-6">
      <video ref={video} playsInline className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden="true" onVolumeChange={(e) => setStumm(e.currentTarget.muted)} />

      {/* Der süße Radio-Apparat */}
      <section data-gruppe aria-label="Wiedergabe" className="flex shrink-0 flex-col items-center gap-5 rounded-[2rem] bg-flaeche p-6 md:w-[22rem]">
        <div className="relative grid aspect-square w-full max-w-[16rem] place-items-center">
          <span aria-hidden="true" className={`absolute inset-0 rounded-full bg-gradient-to-br from-akzent/40 to-transparent blur-xl transition-opacity ${laeuft ? 'opacity-100' : 'opacity-30'}`} />
          <span aria-hidden="true" className="absolute inset-0 rounded-full bg-platte shadow-inner" />
          <span
            aria-hidden="true"
            className={`absolute inset-[6%] rounded-full border-[6px] border-grund/60 ${laeuft ? 'animate-spin' : ''}`}
            style={{ animationDuration: '8s', background: 'repeating-radial-gradient(circle at center, #1b1324 0 6px, #241831 6px 12px)' }}
          />
          <span className="relative grid h-[42%] w-[42%] place-items-center overflow-hidden rounded-full bg-grund ring-4 ring-akzent/50">
            {aktiv && <SenderLogo sender={aktiv} rand="18%" className="h-full w-full" />}
          </span>
        </div>

        <div className="min-h-0 text-center">
          <h1 className="line-clamp-2 text-2xl font-extrabold leading-tight">{aktiv?.name ?? 'Radio'}</h1>
          <p className="mt-1 flex items-center justify-center gap-2 text-sm text-leise">
            <Pegel an={laeuft} />
            {phase.art === 'laedt' ? 'verbindet …' : phase.art === 'fehler' ? FEHLERTEXT[phase.grund].titel : (aktiv?.group.split(';')[0] || 'Radio')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button type="button" aria-label="Voriger Sender" onClick={() => umschalten(-1)} className="balken grid h-14 w-14 place-items-center rounded-full bg-erhoben hover:bg-linie">
            <Symbol name="zurueck" className="h-6 w-6" />
          </button>
          <button
            type="button"
            data-start
            aria-label={an ? 'Pause' : 'Abspielen'}
            onClick={spielePause}
            className="balken grid h-[4.5rem] w-[4.5rem] place-items-center rounded-full bg-akzent text-grund shadow-lg"
          >
            <Symbol name={an ? 'pause' : 'play'} gefuellt={!an} className="h-9 w-9" />
          </button>
          <button type="button" aria-label="Nächster Sender" onClick={() => umschalten(1)} className="balken grid h-14 w-14 rotate-180 place-items-center rounded-full bg-erhoben hover:bg-linie">
            <Symbol name="zurueck" className="h-6 w-6" />
          </button>
        </div>
        <button type="button" onClick={schalteTon} className="balken flex items-center gap-2 rounded-full bg-erhoben px-4 py-2 text-sm font-semibold hover:bg-linie">
          <Symbol name={stumm ? 'stumm' : 'ton'} className="h-5 w-5" />
          {stumm ? 'Ton an' : 'Stumm'}
        </button>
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
