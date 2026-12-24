import { useMemo, useState } from 'react';
import { SenderLogo } from '../komponenten/SenderLogo';
import { SenderListe } from '../komponenten/SenderListe';
import { VirtuelleListe } from '../komponenten/VirtuelleListe';
import { gruppenVon } from '../lib/m3u';
import { ohneRadio, radioQuellenIds } from '../lib/radio';
import { geheZu, spieleAb } from '../lib/navigation';
import { useProgramm } from '../komponenten/SenderTeile';
import { sucheSender } from '../lib/text';
import { useVerzoegert } from '../lib/verzoegert';
import { pruefe, stoppePruefung, useApp } from '../store';
import type { Channel } from '../types';

const ALLE = '';
/** Kann nicht mit einer Gruppe aus einer Playlist zusammenfallen, deren Namen sind getrimmt. */
const FAVORITEN = ' favoriten';

function Geraet({ sender, nr }: { sender: Channel; nr: number }) {
  const { jetzt } = useProgramm(sender);
  return (
    <button
      type="button"
      data-start={nr === 1 || undefined}
      data-sender={sender.id}
      onClick={() => spieleAb(sender.id)}
      style={{ animationDelay: `${Math.min(nr, 14) * 40}ms` }}
      className="balken karte rein flex h-[9.3rem] min-w-0 flex-col rounded-[1.6rem] bg-erhoben p-2 text-left shadow-[inset_0_0.15rem_0_#4a2f73] hover:bg-[#3a2359]"
    >
      <span className="flex min-h-0 w-full flex-1 gap-2">
        <span className="min-w-0 flex-1 rounded-[1.2rem] bg-grund p-1">
          <span className="glas relative block h-full overflow-hidden rounded-[1rem]">
            <SenderLogo sender={sender} rand="12%" className="einschalten h-full w-full" />
          </span>
        </span>
        <span className="flex w-10 shrink-0 flex-col items-center justify-between py-1">
          <span className="font-titel text-2xl font-extrabold leading-none">{String(nr).padStart(2, '0')}</span>
          <span aria-hidden="true" className="h-7 w-6 opacity-50" style={{ background: 'repeating-linear-gradient(0deg, currentColor 0 2px, transparent 2px 6px)' }} />
        </span>
      </span>
      <span className="block w-full px-1.5 pt-1.5">
        <span className="block truncate font-bold leading-tight">{sender.name}</span>
        <span className="balken-leise block truncate text-xs text-leise">{jetzt?.titel ?? sender.group.split(';')[0]}</span>
      </span>
    </button>
  );
}

/** Die Favoriten als Schaufenster voller Fernseher */
function Fernsehwand({ sender }: { sender: readonly Channel[] }) {
  return (
    <div data-gruppe className="-mx-2 grid flex-1 auto-rows-min grid-cols-2 gap-2.5 overflow-y-auto overscroll-contain px-2 py-2 md:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]">
      {sender.map((s, i) => (
        <Geraet key={s.id} sender={s} nr={i + 1} />
      ))}
    </div>
  );
}

export function Sender() {
  const alleMitRadio = useApp((z) => z.sender);
  const quellen = useApp((z) => z.quellen);
  const alle = useMemo(() => ohneRadio(alleMitRadio, radioQuellenIds(quellen)), [alleMitRadio, quellen]);
  const tv = useApp((z) => z.tv);
  const favoriten = useApp((z) => z.favoriten);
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
    if (favoriten.length)
      karte.set(
        FAVORITEN,
        favoriten.map((f) => f.sender),
      );
    return { gruppen: [...(favoriten.length ? [FAVORITEN] : []), ALLE, ...namen], jeGruppe: karte };
  }, [sichtbare, favoriten]);

  // Mit den Favoriten beginnen. Ohne Favoriten auf dem Fernseher gruppenweise, sonst mit allen Sendern.
  const vorgabe = favoriten.length ? FAVORITEN : tv ? (gruppen[1] ?? ALLE) : ALLE;
  const gruppe = wahl !== null && gruppen.includes(wahl) ? wahl : vorgabe;
  const treffer = useMemo(
    () => sucheSender(gruppe === ALLE ? sichtbare : (jeGruppe.get(gruppe) ?? []), suche),
    [gruppe, jeGruppe, sichtbare, suche],
  );
  const name = (g: string): string => (g === ALLE ? 'Alle Sender' : g === FAVORITEN ? 'Favoriten' : g);
  const zahl = (g: string): number => (g === ALLE ? sichtbare.length : (jeGruppe.get(g)?.length ?? 0));

  if (!alle.length && !favoriten.length) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-3">
        <h1 className="text-5xl font-extrabold">{laedt ? 'Sender werden geladen …' : 'Noch keine Sender'}</h1>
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
              className={`balken flex h-[2.700rem] w-full items-center gap-2 rounded-full px-4 text-left hover:bg-flaeche ${g === gruppe ? 'bg-akzent-tief font-semibold text-akzent' : ''}`}
            >
              <span className="min-w-0 flex-1 truncate">{name(g)}</span>
              <span className="balken-leise text-sm tabular-nums text-leise">{zahl(g)}</span>
            </button>
          )}
        />
      </div>

      <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="gruppen-titel">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 id="gruppen-titel" className="min-w-0 flex-1 truncate text-4xl font-extrabold leading-tight max-md:basis-full max-md:text-3xl">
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

        {treffer.length && gruppe === FAVORITEN ? (
          <Fernsehwand sender={treffer} />
        ) : treffer.length ? (
          <SenderListe sender={treffer} suche={suche} label={name(gruppe)} stand={`${gruppe}|${suche}`} />
        ) : (
          <p className="flex-1 text-leise">Kein Sender passt zu „{suche}“. Versuch es mit weniger Buchstaben oder in „Alle Sender“.</p>
        )}

        <footer className="flex min-h-[2.75rem] flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-sm text-leise">
          <span className="flex-1">
            {treffer.length.toLocaleString('de')} Sender
            {versteckt > 0 && gruppe !== FAVORITEN && `, ${versteckt.toLocaleString('de')} nicht erreichbare ausgeblendet`}
          </span>
          {pruefung.laeuft ? (
            <button type="button" className="knopf" onClick={stoppePruefung}>
              Prüfung stoppen ({pruefung.fertig}/{pruefung.gesamt})
            </button>
          ) : (
            <button type="button" className="knopf" onClick={() => void pruefe(gruppe === ALLE ? alle : gruppe === FAVORITEN ? treffer : alle.filter((s) => gruppenVon(s).includes(gruppe)))}>
              Erreichbarkeit prüfen
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
