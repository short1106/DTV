import { useMemo, useState } from 'react';
import { SenderListe } from '../komponenten/SenderListe';
import { VirtuelleListe } from '../komponenten/VirtuelleListe';
import { gruppenVon } from '../lib/m3u';
import { geheZu } from '../lib/navigation';
import { sucheSender } from '../lib/text';
import { useVerzoegert } from '../lib/verzoegert';
import { pruefe, stoppePruefung, useApp } from '../store';
import type { Channel } from '../types';

const ALLE = '';

export function Sender() {
  const alle = useApp((z) => z.sender);
  const tv = useApp((z) => z.tv);
  const ausblenden = useApp((z) => z.einstellungen.toteAusblenden);
  const pruefung = useApp((z) => z.pruefung);
  const laedt = useApp((z) => Object.values(z.laden).some((l) => l.art === 'laedt'));
  const [wahl, setWahl] = useState<string | null>(null);
  const [eingabe, setEingabe] = useState('');
  const suche = useVerzoegert(eingabe);

  const sichtbare = useMemo(() => (ausblenden ? alle.filter((s) => s.status !== 'tot') : alle), [alle, ausblenden]);
  const versteckt = alle.length - sichtbare.length;

  const { gruppen, jeGruppe } = useMemo(() => {
    const karte = new Map<string, Channel[]>();
    for (const s of sichtbare) {
      for (const g of gruppenVon(s)) {
        const liste = karte.get(g);
        if (liste) liste.push(s);
        else karte.set(g, [s]);
      }
    }
    const namen = [...karte.keys()].sort((a, b) => a.localeCompare(b, 'de'));
    return { gruppen: [ALLE, ...namen], jeGruppe: karte };
  }, [sichtbare]);

  // Auf dem Fernseher gruppenweise beginnen, sonst mit allen Sendern.
  const vorgabe = tv ? (gruppen[1] ?? ALLE) : ALLE;
  const gruppe = wahl !== null && gruppen.includes(wahl) ? wahl : vorgabe;
  const treffer = useMemo(
    () => sucheSender(gruppe === ALLE ? sichtbare : (jeGruppe.get(gruppe) ?? []), suche),
    [gruppe, jeGruppe, sichtbare, suche],
  );
  const name = (g: string): string => (g === ALLE ? 'Alle Sender' : g);
  const zahl = (g: string): number => (g === ALLE ? sichtbare.length : (jeGruppe.get(g)?.length ?? 0));

  if (!alle.length) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-3">
        <h1 className="text-3xl font-extrabold">{laedt ? 'Sender werden geladen …' : 'Noch keine Sender'}</h1>
        <p className="max-w-prose text-leise">
          {laedt ? 'Große Listen brauchen einen Moment.' : 'Aktiviere eine Quelle oder füge deine eigene M3U-Playlist hinzu.'}
        </p>
        <button type="button" className="knopf knopf-haupt" onClick={() => geheZu('quellen')}>
          Zu den Quellen
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 gap-5">
      <div className="flex w-[13.500rem] shrink-0 flex-col max-md:hidden">
        <h2 className="mb-3 flex min-h-[2.75rem] items-center px-3 text-xl font-bold">Gruppen</h2>
        <VirtuelleListe
          eintraege={gruppen}
          hoeheRem={2.9}
          schluessel={(g) => g}
          label="Gruppen"
          stand=""
          className="flex-1"
          zeile={(g) => (
            <button
              type="button"
              aria-current={g === gruppe}
              onClick={() => setWahl(g)}
              className={`balken flex h-[2.700rem] w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-flaeche ${g === gruppe ? 'bg-cyan-tief font-semibold text-cyan' : ''}`}
            >
              <span className="min-w-0 flex-1 truncate">{name(g)}</span>
              <span className="balken-leise text-sm tabular-nums text-leise">{zahl(g)}</span>
            </button>
          )}
        />
      </div>

      <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="gruppen-titel">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 id="gruppen-titel" className="min-w-0 flex-1 truncate text-2xl font-extrabold tracking-tight max-md:basis-full">
            {name(gruppe)}
          </h1>
          <select
            aria-label="Gruppe"
            value={gruppe}
            onChange={(e) => setWahl(e.target.value)}
            className="eingabe min-w-0 flex-1 basis-0 md:hidden"
          >
            {gruppen.map((g) => (
              <option key={g} value={g}>
                {name(g)} ({zahl(g)})
              </option>
            ))}
          </select>
          <input
            type="search"
            value={eingabe}
            onChange={(e) => setEingabe(e.target.value)}
            placeholder="In dieser Gruppe suchen"
            aria-label="In dieser Gruppe suchen"
            className="eingabe min-w-0 basis-0 max-md:flex-1 md:w-[15rem] md:basis-auto"
          />
        </div>

        {treffer.length ? (
          <SenderListe sender={treffer} suche={suche} label={name(gruppe)} stand={`${gruppe}|${suche}`} />
        ) : (
          <p className="flex-1 text-leise">Kein Sender passt zu „{suche}“. Versuch es mit weniger Buchstaben oder in „Alle Sender“.</p>
        )}

        <footer className="flex min-h-[2.75rem] flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-sm text-leise">
          <span className="flex-1">
            {treffer.length.toLocaleString('de')} Sender
            {versteckt > 0 && `, ${versteckt.toLocaleString('de')} nicht erreichbare ausgeblendet`}
          </span>
          {pruefung.laeuft ? (
            <button type="button" className="knopf" onClick={stoppePruefung}>
              Prüfung stoppen ({pruefung.fertig}/{pruefung.gesamt})
            </button>
          ) : (
            <button type="button" className="knopf" onClick={() => void pruefe(gruppe === ALLE ? alle : alle.filter((s) => gruppenVon(s).includes(gruppe)))}>
              Erreichbarkeit prüfen
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
