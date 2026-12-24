import { useEffect, useMemo, useRef, useState } from 'react';
import { Poster, VodPoster } from '../komponenten/VodPoster';
import { PosterRaster } from '../komponenten/PosterRaster';
import { DEEPLINK_DIENSTE } from '../lib/vod/deeplink';
import { alleGenres, normalisiereTitel } from '../lib/vod/normalisierung';
import { geheZu, oeffneVod, spieleVod } from '../lib/navigation';
import { useVerzoegert } from '../lib/verzoegert';
import { ladeBibliothek, leereVodVerlauf, reichereVodAn, useApp, vodFortschritt } from '../store';
import type { VodItem } from '../types';

type TypFilter = 'alle' | 'film' | 'serie';
type Sortierung = 'titel' | 'jahr' | 'quelle';

const ALLE_GENRES = '';

function sortiere(items: readonly VodItem[], wie: Sortierung): VodItem[] {
  const kopie = [...items];
  if (wie === 'titel') return kopie.sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
  if (wie === 'jahr') return kopie.sort((a, b) => (b.jahr ?? 0) - (a.jahr ?? 0));
  return kopie.sort((a, b) => a.quelleName.localeCompare(b.quelleName, 'de') || a.titel.localeCompare(b.titel, 'de'));
}

/** Waagerechte „Weiterschauen"-Reihe. */
function Weiterschauen() {
  const verlauf = useApp((z) => z.vodVerlauf);
  if (!verlauf.length) return null;
  return (
    <section aria-labelledby="weiter-titel" className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2 id="weiter-titel" className="text-xl font-bold">
          Weiterschauen
        </h2>
        <button type="button" className="knopf" onClick={leereVodVerlauf}>
          Leeren
        </button>
      </div>
      <div data-gruppe className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
        {verlauf.map((v) => {
          const anteil = v.fortschritt.dauer > 0 ? v.fortschritt.sekunde / v.fortschritt.dauer : 0;
          return (
            <button
              key={v.schluessel}
              type="button"
              data-sender={v.vodId}
              onClick={() => spieleVod(v.vodId, v.folgeId)}
              className="balken karte rein w-[8.5rem] shrink-0 text-left"
            >
              <span className="relative block aspect-[2/3] w-full overflow-hidden rounded-2xl bg-grund ring-akzent focus-visible:ring-2">
                <Poster url={v.posterUrl} titel={v.titel} />
                <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/50">
                  <span className="block h-full bg-akzent" style={{ width: `${Math.max(3, Math.round(anteil * 100))}%` }} />
                </span>
              </span>
              <span className="mt-1.5 block truncate text-sm font-semibold leading-tight">{v.titel}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Externe Dienste ohne offene Schnittstelle – „öffnet extern". */
function ExterneDienste() {
  return (
    <section aria-labelledby="extern-titel" className="mt-6">
      <h2 id="extern-titel" className="mb-2 text-xl font-bold">
        Externe Dienste
      </h2>
      <div data-gruppe className="flex flex-wrap gap-2">
        {DEEPLINK_DIENSTE.map((d) => (
          <a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="knopf flex flex-col items-start gap-0.5 py-2 text-left">
            <span className="font-semibold">{d.name} ↗</span>
            <span className="text-xs text-leise">{d.hinweis}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

export function Bibliothek() {
  const vod = useApp((z) => z.vod);
  const tmdbKey = useApp((z) => z.einstellungen.tmdbKey);
  const [typ, setTyp] = useState<TypFilter>('alle');
  const [genre, setGenre] = useState<string>(ALLE_GENRES);
  const [sort, setSort] = useState<Sortierung>('titel');
  const [eingabe, setEingabe] = useState('');
  const suche = useVerzoegert(eingabe);
  const angereichert = useRef(new Set<string>());

  useEffect(() => {
    if (vod.status === 'leer') void ladeBibliothek();
  }, [vod.status]);

  const genres = useMemo(() => alleGenres(vod.items), [vod.items]);

  const gefiltert = useMemo(() => {
    const q = normalisiereTitel(suche);
    const treffer = vod.items.filter(
      (i) =>
        (typ === 'alle' || i.typ === typ) &&
        (genre === ALLE_GENRES || i.genre.includes(genre)) &&
        (!q || normalisiereTitel(i.titel).includes(q) || (i.originalTitel ? normalisiereTitel(i.originalTitel).includes(q) : false)),
    );
    return sortiere(treffer, sort);
  }, [vod.items, typ, genre, sort, suche]);

  // Fehlende Poster über TMDB nachladen (gedrosselt, nur die ersten sichtbaren).
  useEffect(() => {
    if (!tmdbKey.trim()) return;
    let abbruch = false;
    void (async () => {
      for (const item of gefiltert.slice(0, 24)) {
        if (abbruch) break;
        if (item.posterUrl || angereichert.current.has(item.id)) continue;
        angereichert.current.add(item.id);
        await reichereVodAn(item);
      }
    })();
    return () => {
      abbruch = true;
    };
  }, [gefiltert, tmdbKey]);

  const kopfRechts = (
    <div className="flex items-center gap-2">
      {vod.status === 'laedt' && <span className="text-sm text-leise">lädt …</span>}
      <button type="button" className="knopf" disabled={vod.status === 'laedt'} onClick={() => void ladeBibliothek({ force: true, suche })}>
        Aktualisieren
      </button>
    </div>
  );

  if (vod.status === 'leer' || (!vod.items.length && vod.status === 'laedt')) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-3">
        <h1 className="text-5xl font-extrabold">{vod.status === 'laedt' ? 'Bibliothek wird geladen …' : 'Bibliothek'}</h1>
        <p className="max-w-prose text-leise">
          Füge einen Xtream-Zugang hinzu oder aktiviere in den Einstellungen das Internet Archive bzw. die Mediatheken.
        </p>
        <div className="flex gap-2">
          <button type="button" className="knopf knopf-haupt" onClick={() => geheZu('quellen')}>
            Zu den Quellen
          </button>
          <button type="button" className="knopf" onClick={() => geheZu('einstellungen')}>
            Einstellungen
          </button>
        </div>
        <ExterneDienste />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="mb-4 flex min-h-[2.75rem] items-center justify-between gap-4">
        <h1 className="rein text-4xl font-extrabold md:text-5xl">Bibliothek</h1>
        {kopfRechts}
      </header>

      <Weiterschauen />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Art" className="flex gap-1">
          {(['alle', 'film', 'serie'] as const).map((t) => (
            <button key={t} type="button" aria-pressed={typ === t} className="knopf" onClick={() => setTyp(t)}>
              {t === 'alle' ? 'Alle' : t === 'film' ? 'Filme' : 'Serien'}
            </button>
          ))}
        </div>
        {genres.length > 0 && (
          <select aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)} className="eingabe min-w-0 basis-40">
            <option value={ALLE_GENRES}>Alle Genres</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Sortierung" value={sort} onChange={(e) => setSort(e.target.value as Sortierung)} className="eingabe min-w-0 basis-36">
          <option value="titel">A–Z</option>
          <option value="jahr">Neueste</option>
          <option value="quelle">Quelle</option>
        </select>
        <input
          type="search"
          value={eingabe}
          onChange={(e) => setEingabe(e.target.value)}
          placeholder="Suchen"
          aria-label="In der Bibliothek suchen"
          className="eingabe min-w-0 flex-1 basis-40 md:max-w-xs"
        />
      </div>

      {vod.fehler && !vod.items.length ? (
        <p className="flex-1 text-leise">{vod.fehler}</p>
      ) : gefiltert.length ? (
        <PosterRaster
          items={gefiltert}
          label="Bibliothek"
          stand={`${typ}|${genre}|${sort}|${suche}`}
          karte={(item, nr) => <VodPoster key={item.id} item={item} nr={nr} onClick={() => oeffneVod(item.id)} fortschritt={anteilVon(item)} />}
        />
      ) : (
        <p className="flex-1 text-leise">Nichts gefunden. Weniger Buchstaben, anderes Genre oder „Aktualisieren".</p>
      )}

      <ExterneDienste />
    </div>
  );
}

/** Fortschrittsanteil eines Films (nur Filme zeigen ihn direkt am Poster). */
function anteilVon(item: VodItem): number | undefined {
  if (item.typ !== 'film') return undefined;
  const f = vodFortschritt(item.id);
  return f && f.dauer > 0 ? f.sekunde / f.dauer : undefined;
}
