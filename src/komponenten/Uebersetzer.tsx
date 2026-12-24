import { useEffect, useRef, useState } from 'react';
import { type Erfassung, erfasseFilmTon, istStille } from '../lib/uebersetzer/audio';
import { Erkenner } from '../lib/uebersetzer/client';
import { uebersetzeOnline } from '../lib/uebersetzer/online';
import { SPRACHEN } from '../lib/uebersetzer/sprachen';
import type { UebersetzerModus } from '../types';

export interface UebersetzerStand {
  status: 'aus' | 'laedt' | 'bereit' | 'fehler';
  meldung: string | null;
  untertitel: string | null;
}

const FENSTER_SEK = 6;

function cueText(spur: TextTrack): string {
  const cues = spur.activeCues;
  if (!cues || !cues.length) return '';
  return Array.from(cues)
    .map((c) => ('text' in c ? String((c as VTTCue).text) : ''))
    .join(' ')
    .replace(/<[^>]+>/g, '')
    .trim();
}

/**
 * Bindet den Auto-Übersetzer an ein <video>.
 * - Untertitel-Modus: übersetzt die vorhandene Untertitelspur kostenlos online (kein Modell).
 * - Live-Modus: hört den Ton mit, erkennt ihn on-device (Whisper) und übersetzt den Text online.
 */
export function useUebersetzer(video: HTMLVideoElement | null, modus: UebersetzerModus, sprache: string, versatz = 0): UebersetzerStand {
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

    if (modus === 'untertitel') {
      setStatus('bereit');
      setMeldung(null);
      const spuren = Array.from(video.textTracks);
      const spur = spuren.find((t) => t.kind === 'subtitles' || t.kind === 'captions') ?? spuren[0] ?? null;
      if (!spur) {
        setMeldung('Dieser Titel hat keine Untertitelspur – nutze „Live mithören".');
        return () => {
          lebt = false;
        };
      }
      spur.mode = 'hidden'; // Cues kommen, der Browser zeigt sie nicht – wir zeigen die Übersetzung.
      const cache = new Map<string, string>();
      let letzte = '';
      const beiCue = (): void => {
        const text = cueText(spur);
        if (!text) {
          setUntertitel(null);
          return;
        }
        letzte = text;
        const fertig = cache.get(text);
        if (fertig !== undefined) {
          setUntertitel(fertig);
          return;
        }
        setUntertitel(text); // Original sofort, Übersetzung folgt.
        void uebersetzeOnline(text, spracheRef.current)
          .then((u) => {
            cache.set(text, u);
            if (lebt && letzte === text) setUntertitel(u);
          })
          .catch(() => undefined);
      };
      spur.addEventListener('cuechange', beiCue);
      return () => {
        lebt = false;
        spur.removeEventListener('cuechange', beiCue);
        spur.mode = 'disabled';
        setUntertitel(null);
      };
    }

    // Live-Modus
    let erfassung: Erfassung | null = null;
    let beschaeftigt = false;
    let stilleGemeldet = false;
    const erkenner = new Erkenner();
    setStatus('laedt');
    setMeldung('Spracherkennung wird geladen …');
    erkenner.beiFortschritt((p) => lebt && setMeldung(`Spracherkennung: ${p}%`));

    const uebersetzePivot = async (englisch: string): Promise<string> => {
      const ziel = spracheRef.current;
      if (ziel === 'en' || !englisch) return englisch;
      return uebersetzeOnline(englisch, ziel, 'en');
    };

    void erkenner
      .vorladen()
      .then(() => {
        if (!lebt || !video) return;
        setStatus('bereit');
        setMeldung(null);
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
          void erkenner
            .transkribiere(pcm)
            .then((englisch) => (englisch.trim() ? uebersetzePivot(englisch.trim()) : ''))
            .then((text) => {
              if (lebt && text) setUntertitel(text);
            })
            .catch(() => undefined)
            .finally(() => {
              beschaeftigt = false;
            });
        }, versatz);
      })
      .catch(() => {
        if (!lebt) return;
        setStatus('fehler');
        setUntertitel(null);
        // Kein roher WASM-Fehler (z. B. „Aborted()") über dem Bild – nur ein klarer Hinweis.
        setMeldung('Live-Übersetzung läuft auf diesem Gerät nicht (zu wenig Leistung). Nutze „Untertitel übersetzen" oder ein stärkeres Gerät.');
      });

    return () => {
      lebt = false;
      erfassung?.stoppe();
      erkenner.schliesse();
      setUntertitel(null);
    };
  }, [video, modus, versatz]);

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
const VERSATZ_OPTIONEN: [number, string][] = [
  [0, 'Aus'],
  [3, '3 s'],
  [5, '5 s'],
  [8, '8 s'],
];

export function UebersetzerPanel({
  modus,
  sprache,
  status,
  meldung,
  proxyDa,
  versatz,
  setzeModus,
  setzeSprache,
  setzeVersatz,
  schliesse,
}: {
  modus: UebersetzerModus;
  sprache: string;
  status: UebersetzerStand['status'];
  meldung: string | null;
  proxyDa: boolean;
  versatz: number;
  setzeModus: (m: UebersetzerModus) => void;
  setzeSprache: (c: string) => void;
  setzeVersatz: (v: number) => void;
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
      {modus === 'live' && (
        <div className="mt-3">
          <span className="block text-sm font-semibold">Versatz (Ton läuft nach)</span>
          <div role="group" aria-label="Versatz" className="mt-1 grid grid-cols-4 gap-1">
            {VERSATZ_OPTIONEN.map(([v, text]) => (
              <button key={v} type="button" aria-pressed={versatz === v} className={`knopf px-0 ${versatz === v ? 'bg-akzent text-grund' : ''}`} onClick={() => setzeVersatz(v)}>
                {text}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-leise">Gibt den Ton ein paar Sekunden später aus, damit die Übersetzung dazu passt. Pro Gerät einstellen.</p>
        </div>
      )}
      {modus === 'live' && !proxyDa && <p className="mt-2 text-xs text-leise">Live braucht bei manchen Sendern den Stream-Proxy (Einstellungen), sonst ist die Tonspur nicht lesbar.</p>}
      {modus === 'untertitel' && <p className="mt-2 text-xs text-leise">Übersetzt die Untertitelspur kostenlos online – kein Download.</p>}
      {modus === 'live' && (
        <p className="mt-2 text-xs text-leise">
          {status === 'laedt' ? (meldung ?? 'Spracherkennung wird geladen …') : status === 'fehler' ? (meldung ?? 'Fehler') : 'Hört on-device mit (kleines Modell beim ersten Mal), Übersetzung kostenlos online.'}
        </p>
      )}
    </div>
  );
}
