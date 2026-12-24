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
