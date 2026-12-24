import { useEffect, useSyncExternalStore } from 'react';

export type Ansicht = 'start' | 'sender' | 'radio' | 'programm' | 'bibliothek' | 'suche' | 'quellen' | 'konto' | 'einstellungen';
export type Route =
  | { ansicht: Ansicht }
  | { ansicht: 'player'; senderId: string }
  | { ansicht: 'vod'; vodId: string }
  | { ansicht: 'vodplayer'; vodId: string; folge: string | null };

const ANSICHTEN: readonly Ansicht[] = ['start', 'sender', 'radio', 'programm', 'bibliothek', 'suche', 'quellen', 'konto', 'einstellungen'];

function lies(): string {
  return location.hash;
}

function parse(hash: string): Route {
  const [erster = '', zweiter, dritter] = hash.replace(/^#\/?/, '').split('/');
  if (erster === 'player' && zweiter) return { ansicht: 'player', senderId: decodeURIComponent(zweiter) };
  if (erster === 'vod' && zweiter) return { ansicht: 'vod', vodId: decodeURIComponent(zweiter) };
  if (erster === 'vodplayer' && zweiter)
    return { ansicht: 'vodplayer', vodId: decodeURIComponent(zweiter), folge: dritter ? decodeURIComponent(dritter) : null };
  return { ansicht: ANSICHTEN.find((a) => a === erster) ?? 'start' };
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (fn) => {
      addEventListener('hashchange', fn);
      return () => removeEventListener('hashchange', fn);
    },
    lies,
  );
  return parse(hash);
}

/** Aus einer Ansicht geöffnet? Dann führt „Zurück" im Browser-Verlauf zurück, sonst zum Senderbrowser. */
let playerAusApp = false;

export function geheZu(ansicht: Ansicht): void {
  location.hash = `#/${ansicht}`;
}

export function spieleAb(senderId: string): void {
  playerAusApp = true;
  location.hash = `#/player/${encodeURIComponent(senderId)}`;
}

export function oeffneVod(vodId: string): void {
  location.hash = `#/vod/${encodeURIComponent(vodId)}`;
}

export function spieleVod(vodId: string, folge?: string | null): void {
  location.hash = `#/vodplayer/${encodeURIComponent(vodId)}${folge ? `/${encodeURIComponent(folge)}` : ''}`;
}

/** Umschalten im Player ersetzt den Eintrag, damit „Zurück“ den Player schließt statt den vorigen Sender zu öffnen. */
export function zappe(senderId: string): void {
  location.replace(`#/player/${encodeURIComponent(senderId)}`);
}

function schliessePlayer(): void {
  if (playerAusApp) history.back();
  else location.replace('#/sender');
  playerAusApp = false;
}

/** Offene Ebenen (Dialoge, Overlays). Die oberste bekommt „Zurück" zuerst. */
const ebenen: (() => void)[] = [];

export function useZurueck(fn: () => void): void {
  useEffect(() => {
    ebenen.push(fn);
    return () => {
      ebenen.splice(ebenen.lastIndexOf(fn), 1);
    };
  }, [fn]);
}

/** Eine Ebene hoch. false, wenn schon auf der Startseite. */
export function zurueck(): boolean {
  const oberste = ebenen[ebenen.length - 1];
  if (oberste) {
    oberste();
    return true;
  }
  const route = parse(lies());
  if (route.ansicht === 'player') schliessePlayer();
  else if (route.ansicht === 'vodplayer') location.replace(`#/vod/${encodeURIComponent(route.vodId)}`);
  else if (route.ansicht === 'vod') location.replace('#/bibliothek');
  else if (route.ansicht !== 'start') geheZu('start');
  else return false;
  return true;
}
