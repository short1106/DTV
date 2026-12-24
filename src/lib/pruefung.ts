import type { Channel, SenderStatus } from '../types';
import { istNativ, nativKopf } from './nativ';
import { artAusStatus, fetchMitLimit, istMixedContent, NetzFehler, type FehlerArt, unterscheideFehler } from './netz';
import { streamTyp } from './url';

const LIMIT = 8000;

export function statusAusFehler(art: FehlerArt | null): SenderStatus {
  switch (art) {
    case null:
      return 'ok';
    case 'gesperrt':
      return 'geoblockt';
    case 'netzwerk':
    case 'nichtGefunden':
    case 'timeout':
      return 'tot';
    default:
      // CORS, http auf https-Seite oder 5xx sagen nichts Sicheres über den Sender.
      return 'unbekannt';
  }
}

/** Fragt eine Adresse kurz an. null heißt: antwortet normal. */
export async function diagnose(url: string): Promise<FehlerArt | null> {
  if (istMixedContent(url)) return 'unsicher';
  try {
    const { antwort, abbrechen } = await fetchMitLimit(url, LIMIT, { cache: 'no-store' });
    abbrechen();
    return artAusStatus(antwort.status);
  } catch (e) {
    if (e instanceof NetzFehler) return e.art;
    if (!istNativ) return unterscheideFehler(url);
    try {
      const status = await nativKopf(url, LIMIT);
      // Manche Server kennen HEAD nicht, leben aber.
      return status === 405 || status === 501 ? null : artAusStatus(status);
    } catch {
      return navigator.onLine ? 'netzwerk' : 'offline';
    }
  }
}

export interface PruefOptionen {
  parallel: number;
  signal: AbortSignal;
  ergebnis: (sender: Channel, status: SenderStatus) => void;
  /** Bereitet die Prüf-Adresse auf (z. B. über den Proxy), damit die Quote realistisch ist. */
  bereite?: (url: string) => string;
}

/**
 * Prüft Sender der Reihe nach mit begrenzter Parallelität.
 * Bei vielen Netzfehlern am Stück liegt es am eigenen Anschluss: dann abbrechen und nichts als tot werten.
 */
export async function pruefeSender(liste: readonly Channel[], o: PruefOptionen): Promise<'fertig' | 'abgebrochen' | 'offline'> {
  const VERDACHT = 20;
  let naechster = 0;
  let offline = false;
  let wartend: Channel[] = [];
  const arbeite = async (): Promise<void> => {
    while (!offline && !o.signal.aborted) {
      const sender = liste[naechster++];
      if (!sender) return;
      const typ = streamTyp(sender.url);
      if (typ === 'embed' || typ === 'protokoll') {
        o.ergebnis(sender, 'unbekannt');
        continue;
      }
      const art = await diagnose(o.bereite ? o.bereite(sender.url) : sender.url);
      if (o.signal.aborted) return;
      if (art === 'offline') offline = true;
      else if (art === 'netzwerk') {
        wartend.push(sender);
        if (wartend.length >= VERDACHT) offline = true;
      } else {
        // Anschluss funktioniert, also waren die Fehler davor echt.
        for (const s of wartend) o.ergebnis(s, 'tot');
        wartend = [];
        o.ergebnis(sender, statusAusFehler(art));
      }
    }
  };
  await Promise.all(Array.from({ length: o.parallel }, arbeite));
  if (o.signal.aborted) return 'abgebrochen';
  if (offline) return 'offline';
  if (wartend.length < liste.length) for (const s of wartend) o.ergebnis(s, 'tot');
  return 'fertig';
}
