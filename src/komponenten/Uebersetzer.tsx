import { useEffect, useRef, useState } from 'react';
import { type Erfassung, erfasseFilmTon, istStille } from '../lib/uebersetzer/audio';
import { Uebersetzer as Motor } from '../lib/uebersetzer/client';
import { nllbVon, SPRACHEN, spracheVon } from '../lib/uebersetzer/sprachen';
import type { UebersetzerModus } from '../types';

export interface UebersetzerStand {
  status: 'aus' | 'laedt' | 'bereit' | 'fehler';
  meldung: string | null;
  untertitel: string | null;
}

const FENSTER_SEK = 6;

/** Bindet den Auto-Übersetzer an ein <video>: Untertitelspuren oder Live-Ton, jeweils übersetzt. */
export function useUebersetzer(video: HTMLVideoElement | null, modus: UebersetzerModus, sprache: string): UebersetzerStand {
  const [status, setStatus] = useState<UebersetzerStand['status']>('aus');
  const [meldung, setMeldung] = useState<string | null>(null);
  const [untertitel, setUntertitel] = useState<string | null>(null);
  const spracheRef = useRef(sprache);
  spracheRef.current = sprache;

  useEffect(() => {
    if (!video || modus === 'aus') {
      setStatus('aus');
      setMeldung(null);
      setUntertitel(null);
      return;
    }
    let lebt = true;
    let erfassung: Erfassung | null = null;
    let spur: TextTrack | null = null;
    let beiCue: (() => void) | null = null;
    const motor = new Motor();
    const zielNllb = (): string => spracheVon(spracheRef.current).nllb;

    setStatus('laedt');
    setMeldung('Modell wird geladen …');
    motor.beiFortschritt((was, p) => lebt && setMeldung(`${was}: ${p}%`));

    const uebersetzePivot = async (englisch: string): Promise<string> => {
      const ziel = zielNllb();
      if (ziel === 'eng_Latn' || !englisch) return englisch;
      return motor.uebersetze(englisch, 'eng_Latn', ziel);
    };

    void motor
      .vorladen(modus, modus === 'untertitel' || spracheRef.current !== 'en')
      .then(() => {
        if (!lebt) return;
        setStatus('bereit');
        setMeldung(null);
        if (modus === 'live') starteLive();
        else starteUntertitel();
      })
      .catch((e: unknown) => {
        if (lebt) {
          setStatus('fehler');
          setMeldung(e instanceof Error ? e.message : 'Übersetzer konnte nicht starten.');
        }
      });

    function starteLive(): void {
      if (!video) return;
      let beschaeftigt = false;
      let stilleGemeldet = false;
      erfassung = erfasseFilmTon(video, FENSTER_SEK, (pcm) => {
        if (!lebt || beschaeftigt) return;
        if (istStille(pcm)) {
          if (!stilleGemeldet) {
            stilleGemeldet = true;
            setMeldung('Kein Ton lesbar – Live-Übersetzung braucht den Stream-Proxy (CORS).');
          }
          return;
        }
        stilleGemeldet = false;
        beschaeftigt = true;
        void motor
          .transkribiere(pcm)
          .then((englisch) => (englisch.trim() ? uebersetzePivot(englisch.trim()) : ''))
          .then((text) => {
            if (lebt && text) setUntertitel(text);
          })
          .catch(() => undefined)
          .finally(() => {
            beschaeftigt = false;
          });
      });
    }

    function starteUntertitel(): void {
      if (!video) return;
      const spuren = Array.from(video.textTracks);
      spur = spuren.find((t) => t.kind === 'subtitles' || t.kind === 'captions') ?? spuren[0] ?? null;
      if (!spur) {
        setMeldung('Dieser Titel hat keine Untertitelspur. Nutze den Live-Modus.');
        return;
      }
      spur.mode = 'hidden'; // Cues kommen, der Browser zeigt sie aber nicht – wir zeigen die Übersetzung.
      const quelleNllb = spur.language ? nllbVon(SPRACHEN.find((s) => s.code === spur?.language?.slice(0, 2))?.whisper ?? '') : 'eng_Latn';
      const aktuell = spur;
      beiCue = () => {
        const cues = aktuell.activeCues;
        if (!cues || !cues.length) {
          setUntertitel(null);
          return;
        }
        const text = Array.from(cues)
          .map((c) => ('text' in c ? String((c as VTTCue).text) : ''))
          .join(' ')
          .replace(/<[^>]+>/g, '')
          .trim();
        if (!text) return;
        const ziel = zielNllb();
        if (quelleNllb === ziel) {
          setUntertitel(text);
          return;
        }
        void motor
          .uebersetze(text, quelleNllb, ziel)
          .then((u) => lebt && setUntertitel(u))
          .catch(() => lebt && setUntertitel(text));
      };
      aktuell.addEventListener('cuechange', beiCue);
    }

    return () => {
      lebt = false;
      erfassung?.stoppe();
      if (spur && beiCue) {
        spur.removeEventListener('cuechange', beiCue);
        spur.mode = 'disabled';
      }
      motor.schliesse();
      setUntertitel(null);
    };
  }, [video, modus]);

  return { status, meldung, untertitel };
}

/** Übersetzte Zeile (unten) und Statushinweis (oben) – für beide Player gleich. */
export function UebersetzerOverlay({ stand, modus }: { stand: UebersetzerStand; modus: UebersetzerModus }) {
  if (modus === 'aus') return null;
  return (
    <>
      {stand.untertitel && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[8vh] z-30 flex justify-center px-4">
          <p className="max-w-3xl rounded-lg bg-black/75 px-4 py-2 text-center text-lg font-semibold leading-snug text-white md:text-2xl">{stand.untertitel}</p>
        </div>
      )}
      {stand.meldung && <div className="pointer-events-none fixed left-3 top-16 z-30 max-w-[70%] rounded-full bg-black/70 px-3 py-1 text-xs text-white">{stand.meldung}</div>}
    </>
  );
}

/** Auswahl von Modus und Zielsprache – für beide Player gleich. */
export function UebersetzerPanel({
  modus,
  sprache,
  status,
  meldung,
  proxyDa,
  setzeModus,
  setzeSprache,
  schliesse,
}: {
  modus: UebersetzerModus;
  sprache: string;
  status: UebersetzerStand['status'];
  meldung: string | null;
  proxyDa: boolean;
  setzeModus: (m: UebersetzerModus) => void;
  setzeSprache: (c: string) => void;
  schliesse: () => void;
}) {
  const optionen: [UebersetzerModus, string][] = [
    ['aus', 'Aus'],
    ['untertitel', 'Untertitel übersetzen'],
    ['live', 'Live mithören (Beta)'],
  ];
  return (
    <div role="dialog" aria-label="Übersetzer" className="fixed right-3 top-16 z-40 w-72 rounded-2xl bg-flaeche p-4 shadow-xl ring-1 ring-white/10">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">Auto-Übersetzer</h3>
        <button type="button" aria-label="Schließen" className="text-leise hover:text-text" onClick={schliesse}>
          ✕
        </button>
      </div>
      <div role="group" aria-label="Modus" className="mt-3 flex flex-col gap-1.5">
        {optionen.map(([m, text]) => (
          <button key={m} type="button" aria-pressed={modus === m} className={`knopf justify-start ${modus === m ? 'bg-akzent text-grund' : ''}`} onClick={() => setzeModus(m)}>
            {text}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-semibold">
        Zielsprache
        <select value={sprache} onChange={(e) => setzeSprache(e.target.value)} className="eingabe mt-1 w-full">
          {SPRACHEN.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {modus === 'live' && !proxyDa && <p className="mt-2 text-xs text-leise">Live braucht bei manchen Sendern den Stream-Proxy (Einstellungen), sonst ist die Tonspur nicht lesbar.</p>}
      {modus !== 'aus' && (
        <p className="mt-2 text-xs text-leise">
          {status === 'laedt' ? (meldung ?? 'Modell wird geladen …') : status === 'fehler' ? (meldung ?? 'Fehler') : 'Läuft auf dem Gerät. Erster Start lädt ein Modell (~100–300 MB).'}
        </p>
      )}
    </div>
  );
}
