import { useEffect, useSyncExternalStore } from 'react';

export type Ansicht = 'start' | 'sender' | 'programm' | 'suche' | 'quellen' | 'konto' | 'einstellungen';
export type Route = { ansicht: Ansicht } | { ansicht: 'player'; senderId: string };

const ANSICHTEN: readonly Ansicht[] = ['start', 'sender', 'programm', 'suche', 'quellen', 'konto', 'einstellungen'];

function lies(): string {
  return location.hash;
}

function parse(hash: string): Route {
  const [erster = '', zweiter] = hash.replace(/^#\/?/, '').split('/');
  if (erster === 'player' && zweiter) return { ansicht: 'player', senderId: decodeURIComponent(zweiter) };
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
  const { ansicht } = parse(lies());
  if (ansicht === 'player') schliessePlayer();
  else if (ansicht !== 'start') geheZu('start');
  else return false;
  return true;
}
