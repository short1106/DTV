import { useEffect, useRef, useState } from 'react';
import { type Erfassung, erfasseFilmTon, istStille } from '../lib/uebersetzer/audio';
import { Erkenner } from '../lib/uebersetzer/client';
import { Bildleser } from '../lib/uebersetzer/ocr';
import { uebersetzeOnline } from '../lib/uebersetzer/online';
import { uebersetzeTonServer } from '../lib/uebersetzer/server';
import { SPRACHEN } from '../lib/uebersetzer/sprachen';
import type { UebersetzerModus } from '../types';

export interface UebersetzerStand {
  status: 'aus' | 'laedt' | 'bereit' | 'fehler';
  meldung: string | null;
  untertitel: string | null;
}

const FENSTER_SEK = 6;
const OCR_TAKT_MS = 2500;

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
 * Ein Auto-Übersetzer, der ALLES übersetzt, was der Sender/Film hergibt – gleichzeitig,
 * automatisch, ohne Umschalten und ohne Proxy-Einstellungen:
 *  - die vorhandene Untertitelspur (falls vorhanden),
 *  - die gesprochene Sprache (on-device erkannt, dann online übersetzt),
 *  - Text, der im Bild steht (eingebrannte Untertitel/Einblendungen, per OCR).
 * Jede Quelle, die lesbar ist, trägt bei; was nicht lesbar ist, wird still übersprungen.
 */
export function useUebersetzer(video: HTMLVideoElement | null, modus: UebersetzerModus, sprache: string, versatz = 0, server = ''): UebersetzerStand {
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
    setStatus('bereit');
    setMeldung(null);

    // Fire-TV-App: schwere On-Device-Modelle (Spracherkennung, Bild-OCR) überlasten das
    // Gerät – der Ton setzt aus, teils stürzt es ab. Dort läuft nur die leichte
    // Untertitelspur-Übersetzung; Ton- und Bildtext bleiben PC/Handy vorbehalten.
    const nativ = Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
    const schwach = nativ;

    // Gemeinsame Anzeige: die zuletzt eingetroffene Übersetzung gewinnt; gelöscht wird
    // nur, wenn eine Weile gar nichts mehr kam.
    let letzteAnzeige = 0;
    const zeige = (text: string | null): void => {
      if (!lebt) return;
      const jetzt = Date.now();
      if (text) {
        letzteAnzeige = jetzt;
        setUntertitel(text);
      } else if (jetzt - letzteAnzeige > 2000) {
        setUntertitel(null);
      }
    };

    const uebersetze = async (text: string, quelle = 'auto'): Promise<string> => {
      const ziel = spracheRef.current;
      if (!text) return '';
      if (quelle === ziel) return text;
      try {
        return await uebersetzeOnline(text, ziel, quelle);
      } catch {
        return text;
      }
    };

    // --- Quelle 1: vorhandene Untertitelspur ---
    const spuren = Array.from(video.textTracks);
    const spur = spuren.find((t) => t.kind === 'subtitles' || t.kind === 'captions') ?? null;
    const spurCache = new Map<string, string>();
    let beiCue: (() => void) | null = null;
    if (spur) {
      spur.mode = 'hidden';
      let letzte = '';
      beiCue = (): void => {
        const text = cueText(spur);
        if (!text) return;
        letzte = text;
        const fertig = spurCache.get(text);
        if (fertig !== undefined) {
          zeige(fertig);
          return;
        }
        void uebersetze(text).then((u) => {
          spurCache.set(text, u);
          if (lebt && letzte === text) zeige(u);
        });
      };
      spur.addEventListener('cuechange', beiCue);
    }

    // --- Quelle 2: gesprochene Sprache (Whisper on-device) – nur auf starken Geräten ---
    let erfassung: Erfassung | null = null;
    let beschaeftigt = false;
    let erkenner: Erkenner | null = null;
    if (!schwach) {
      const erk = new Erkenner();
      erkenner = erk;
      setStatus('laedt');
      erk.beiFortschritt((p) => lebt && setMeldung(`Übersetzer lädt … ${p}%`));
      void erk
        .vorladen()
        .then(() => {
          if (!lebt || !video) return;
          setStatus('bereit');
          setMeldung(null);
          erfassung = erfasseFilmTon(
            video,
            FENSTER_SEK,
            (pcm) => {
              if (!lebt || beschaeftigt || istStille(pcm)) return;
              beschaeftigt = true;
              void erk
                .transkribiere(pcm)
                .then((englisch) => (englisch.trim() ? uebersetze(englisch.trim(), 'en') : ''))
                .then((text) => {
                  if (lebt && text) zeige(text);
                })
                .catch(() => undefined)
                .finally(() => {
                  beschaeftigt = false;
                });
            },
            versatz,
          );
        })
        .catch(() => {
          // Gerät zu schwach für die Spracherkennung – Untertitelspur und Bildtext laufen weiter.
          if (lebt) {
            setStatus('bereit');
            setMeldung(null);
          }
        });
    } else if (server) {
      // Schwaches Gerät mit eigenem Worker: Ton zum Server schicken, der ihn per
      // Workers AI erkennt UND übersetzt. Keine Last auf dem Gerät, kein Tonaussetzer.
      erfassung = erfasseFilmTon(
        video,
        FENSTER_SEK,
        (pcm) => {
          if (!lebt || beschaeftigt || istStille(pcm)) return;
          beschaeftigt = true;
          void uebersetzeTonServer(server, pcm, spracheRef.current)
            .then((text) => {
              if (lebt && text) zeige(text);
            })
            .catch(() => undefined)
            .finally(() => {
              beschaeftigt = false;
            });
        },
        versatz,
      );
    }

    // --- Quelle 3: Text im Bild (OCR) ---
    let ocrTimer: number | null = null;
    let ocrLaeuft = false;
    let leser: Bildleser | null = null;
    const ocrCache = new Map<string, string>();
    const canvas = document.createElement('canvas');
    const ctx2d = canvas.getContext('2d');
    if (ctx2d && !schwach) {
      const leserLokal = new Bildleser();
      leser = leserLokal;
      const tick = async (): Promise<void> => {
        if (!lebt || ocrLaeuft || !video || video.videoWidth === 0) return;
        ocrLaeuft = true;
        try {
          const breite = 640;
          const skala = breite / video.videoWidth;
          const hoehe = Math.round(video.videoHeight * skala);
          canvas.width = breite;
          canvas.height = hoehe;
          ctx2d.drawImage(video, 0, 0, breite, hoehe);
          const text = await leserLokal.lies(canvas); // wirft bei nicht lesbarem (getaintetem) Bild
          if (lebt && text && text.replace(/[^\p{L}\p{N}]/gu, '').length >= 2) {
            const fertig = ocrCache.get(text);
            if (fertig !== undefined) {
              zeige(fertig);
            } else {
              void uebersetze(text).then((u) => {
                ocrCache.set(text, u);
                if (lebt) zeige(u);
              });
            }
          }
        } catch {
          /* Bild nicht lesbar oder OCR nicht verfügbar – still überspringen */
        } finally {
          ocrLaeuft = false;
        }
      };
      ocrTimer = window.setInterval(() => void tick(), OCR_TAKT_MS);
    }

    return () => {
      lebt = false;
      if (spur && beiCue) {
        spur.removeEventListener('cuechange', beiCue);
        spur.mode = 'disabled';
      }
      erfassung?.stoppe();
      erkenner?.schliesse();
      if (ocrTimer !== null) clearInterval(ocrTimer);
      void leser?.schliesse();
      setUntertitel(null);
    };
  }, [video, modus, versatz, server]);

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

const VERSATZ_OPTIONEN: [number, string][] = [
  [0, 'Aus'],
  [3, '3 s'],
  [5, '5 s'],
  [8, '8 s'],
];

/** Ein Schalter (an/aus), Zielsprache und Versatz – für beide Player gleich. */
export function UebersetzerPanel({
  modus,
  sprache,
  status,
  meldung,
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
  versatz: number;
  setzeModus: (m: UebersetzerModus) => void;
  setzeSprache: (c: string) => void;
  setzeVersatz: (v: number) => void;
  schliesse: () => void;
}) {
  const an = modus === 'an';
  return (
    <div role="dialog" aria-label="Übersetzer" className="fixed right-3 top-16 z-40 w-72 rounded-2xl bg-flaeche p-4 shadow-xl ring-1 ring-white/10">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">Auto-Übersetzer</h3>
        <button type="button" aria-label="Schließen" className="text-leise hover:text-text" onClick={schliesse}>
          ✕
        </button>
      </div>
      <button type="button" aria-pressed={an} className={`knopf mt-3 w-full justify-center ${an ? 'bg-akzent text-grund' : ''}`} onClick={() => setzeModus(an ? 'aus' : 'an')}>
        {an ? 'Übersetzen: an' : 'Übersetzen: aus'}
      </button>
      <p className="mt-2 text-xs text-leise">Übersetzt alles zugleich: gesprochene Sprache, Untertitelspur und Text im Bild. Automatisch, ohne weitere Einstellungen.</p>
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
      {an && (
        <div className="mt-3">
          <span className="block text-sm font-semibold">Versatz (Ton läuft nach)</span>
          <div role="group" aria-label="Versatz" className="mt-1 grid grid-cols-4 gap-1">
            {VERSATZ_OPTIONEN.map(([v, text]) => (
              <button key={v} type="button" aria-pressed={versatz === v} className={`knopf px-0 ${versatz === v ? 'bg-akzent text-grund' : ''}`} onClick={() => setzeVersatz(v)}>
                {text}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-leise">Gibt den Ton ein paar Sekunden später aus, damit die Übersetzung synchron dazu passt.</p>
        </div>
      )}
      {an && status === 'laedt' && <p className="mt-2 text-xs text-leise">{meldung ?? 'Übersetzer lädt …'}</p>}
    </div>
  );
}
