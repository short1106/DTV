import type { VodItem } from '../../types';

/** Führende Artikel, die beim Vergleich wegfallen (mehrsprachig). */
const ARTIKEL = /^(der|die|das|ein|eine|the|a|an|le|la|les|el|los|las|il|lo|gli|i)\s+/;

/**
 * Vergleichsform eines Titels: Kleinschreibung, ohne Akzente, ohne führenden Artikel,
 * ohne Klammerzusätze/Qualitätstags und ohne Satzzeichen. So treffen sich „The Matrix",
 * „Matrix" und „MATRIX (1999) [HD]" im selben Schlüssel.
 */
export function normalisiereTitel(roh: string): string {
  let t = roh.toLowerCase();
  // Akzente entfernen (é → e), ß → ss.
  t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
  // Klammerzusätze, Qualitäts-/Sprach-Tags.
  t = t.replace(/[([{].*?[)\]}]/g, ' ');
  t = t.replace(/\b(hd|fhd|uhd|4k|sd|hevc|x264|x265|multi|dual|ov|omu|german|deutsch|english)\b/gi, ' ');
  // Jahr am Ende/irgendwo als eigenes Wort.
  t = t.replace(/\b(19|20)\d{2}\b/g, ' ');
  // Satzzeichen zu Leerzeichen.
  t = t.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  t = t.replace(ARTIKEL, '');
  return t.replace(/\s+/g, ' ').trim();
}

/** Zieht eine vierstellige Jahreszahl aus einem Titel, falls vorhanden. */
export function jahrAusTitel(roh: string): number | null {
  const treffer = roh.match(/\b(19\d{2}|20\d{2})\b/);
  return treffer ? Number(treffer[0]) : null;
}

/** Schlüssel zum Zusammenführen: normalisierter Titel + Jahr. */
export function mergeSchluessel(item: Pick<VodItem, 'titel' | 'jahr' | 'typ'>): string {
  return `${item.typ}|${normalisiereTitel(item.titel)}|${item.jahr ?? ''}`;
}

/** Übernimmt fehlende Felder aus einem Duplikat, ohne vorhandene zu überschreiben. */
function ergaenze(ziel: VodItem, quelle: VodItem): VodItem {
  return {
    ...ziel,
    originalTitel: ziel.originalTitel ?? quelle.originalTitel,
    jahr: ziel.jahr ?? quelle.jahr,
    beschreibung: ziel.beschreibung ?? quelle.beschreibung,
    posterUrl: ziel.posterUrl ?? quelle.posterUrl,
    laufzeit: ziel.laufzeit ?? quelle.laufzeit,
    tmdbId: ziel.tmdbId ?? quelle.tmdbId,
    genre: ziel.genre.length ? ziel.genre : quelle.genre,
  };
}

/**
 * Führt Dubletten zusammen: gleicher Titel + Jahr. Die Quelle mit der höchsten Priorität
 * gewinnt (ihre Stream-Adresse bleibt), fehlende Metadaten werden aus den anderen ergänzt.
 */
export function vereine(items: readonly VodItem[]): VodItem[] {
  const karte = new Map<string, VodItem>();
  for (const item of items) {
    const schluessel = mergeSchluessel(item);
    const vorhanden = karte.get(schluessel);
    if (!vorhanden) {
      karte.set(schluessel, item);
    } else if (item.prioritaet > vorhanden.prioritaet) {
      karte.set(schluessel, ergaenze(item, vorhanden));
    } else {
      karte.set(schluessel, ergaenze(vorhanden, item));
    }
  }
  return [...karte.values()];
}

/** Alle Genres der Liste, alphabetisch und ohne Dubletten. */
export function alleGenres(items: readonly VodItem[]): string[] {
  const menge = new Set<string>();
  for (const i of items) for (const g of i.genre) if (g.trim()) menge.add(g.trim());
  return [...menge].sort((a, b) => a.localeCompare(b, 'de'));
}
