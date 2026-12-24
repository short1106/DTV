/**
 * Dreiwege-Abgleich zwischen Gerät und Tresor.
 * `basis` ist der zuletzt gemeinsame Stand (Schlüssel → JSON). So lassen sich lokale
 * Löschungen von fremden Neuzugängen unterscheiden, ohne jede Aktion einzeln zu protokollieren.
 */
export interface Aenderung {
  schluessel: string;
  /** null = gelöscht */
  wert: string | null;
}

export interface Abgleich {
  lokal: Map<string, string>;
  basis: Map<string, string>;
  senden: Aenderung[];
}

export function gleicheAb(
  lokal: ReadonlyMap<string, string>,
  basis: ReadonlyMap<string, string>,
  fern: readonly Aenderung[],
  /** Wählt bei beidseitiger Änderung den Gewinner */
  waehle: (schluessel: string, lokal: string, fern: string) => string = (_s, l) => l,
): Abgleich {
  const neuLokal = new Map(lokal);
  const neuBasis = new Map(basis);
  for (const { schluessel, wert } of fern) {
    const hier = lokal.get(schluessel);
    const lokalGeaendert = hier !== basis.get(schluessel);
    if (wert === null) {
      neuBasis.delete(schluessel);
      if (!lokalGeaendert) neuLokal.delete(schluessel);
    } else {
      neuBasis.set(schluessel, wert);
      if (!lokalGeaendert) neuLokal.set(schluessel, wert);
      else if (hier !== undefined) neuLokal.set(schluessel, waehle(schluessel, hier, wert));
    }
  }
  const senden: Aenderung[] = [];
  for (const [schluessel, wert] of neuLokal) if (neuBasis.get(schluessel) !== wert) senden.push({ schluessel, wert });
  for (const schluessel of neuBasis.keys()) if (!neuLokal.has(schluessel)) senden.push({ schluessel, wert: null });
  return { lokal: neuLokal, basis: new Map(neuLokal), senden };
}
