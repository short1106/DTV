import { useEffect, useRef, useState } from 'react';
import { Poster } from '../komponenten/VodPoster';
import { Symbol } from '../komponenten/Symbol';
import { ARCHIVE_QUELLE } from '../lib/vod/archive';
import { geheZu, spieleVod, zurueck } from '../lib/navigation';
import { ladeStaffeln, reichereVodAn, useApp, vodFortschritt, vodSchluessel } from '../store';
import type { VodFolge, VodItem, VodStaffel } from '../types';

function mmss(sek: number): string {
  const m = Math.floor(sek / 60);
  const s = Math.floor(sek % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function Meta({ item }: { item: VodItem }) {
  const teile = [
    item.jahr?.toString(),
    item.typ === 'serie' ? 'Serie' : item.laufzeit ? `${item.laufzeit} Min.` : null,
    item.quelleName,
  ].filter(Boolean);
  return <p className="text-leise">{teile.join(' · ')}</p>;
}

function FilmKnopf({ item }: { item: VodItem }) {
  const f = vodFortschritt(item.id);
  const weiter = f && f.sekunde > 30 && (f.dauer === 0 || f.sekunde < f.dauer * 0.95);
  return (
    <button type="button" data-start className="knopf knopf-haupt flex items-center gap-2" onClick={() => spieleVod(item.id, null)}>
      <Symbol name="play" gefuellt className="h-5 w-5" />
      {weiter ? `Weiterschauen ab ${mmss(f.sekunde)}` : 'Abspielen'}
    </button>
  );
}

function FolgenListe({ item, staffeln }: { item: VodItem; staffeln: VodStaffel[] }) {
  const [staffel, setStaffel] = useState(() => staffeln[0]?.nummer ?? 1);
  const aktuelle = staffeln.find((s) => s.nummer === staffel) ?? staffeln[0];
  if (!aktuelle) return null;
  const folge = (f: VodFolge): void => spieleVod(item.id, f.id);
  return (
    <div>
      {staffeln.length > 1 && (
        <div role="group" aria-label="Staffel" className="mb-3 flex flex-wrap gap-2">
          {staffeln.map((s) => (
            <button key={s.nummer} type="button" aria-pressed={s.nummer === staffel} className="knopf" onClick={() => setStaffel(s.nummer)}>
              Staffel {s.nummer}
            </button>
          ))}
        </div>
      )}
      <ul data-gruppe className="flex flex-col gap-1.5">
        {aktuelle.folgen.map((f, i) => {
          const fort = vodFortschritt(vodSchluessel(item, f));
          const anteil = fort && fort.dauer > 0 ? fort.sekunde / fort.dauer : 0;
          return (
            <li key={f.id}>
              <button
                type="button"
                data-start={i === 0 || undefined}
                onClick={() => folge(f)}
                className="balken flex w-full items-center gap-3 rounded-xl bg-flaeche p-2 text-left hover:bg-erhoben"
              >
                <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-grund">
                  <Poster url={f.standbild ?? item.posterUrl} titel={f.titel} />
                  {anteil > 0 && (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
                      <span className="block h-full bg-akzent" style={{ width: `${Math.round(anteil * 100)}%` }} />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-titel text-lg font-extrabold tabular-nums text-leise">{String(f.nummer).padStart(2, '0')}</span>
                    <span className="truncate font-semibold">{f.titel}</span>
                  </span>
                  {f.beschreibung && <span className="line-clamp-1 text-sm text-leise">{f.beschreibung}</span>}
                </span>
                <Symbol name="play" gefuellt className="h-5 w-5 shrink-0 text-leise" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function VodDetail({ vodId }: { vodId: string }) {
  const item = useApp((z) => z.vod.items.find((i) => i.id === vodId) ?? null);
  const tmdbKey = useApp((z) => z.einstellungen.tmdbKey);
  const [staffeln, setStaffeln] = useState<VodStaffel[] | null>(null);
  const [laedtFolgen, setLaedtFolgen] = useState(false);
  const geladen = useRef(false);

  useEffect(() => {
    if (!item || geladen.current) return;
    geladen.current = true;
    if (tmdbKey.trim()) void reichereVodAn(item);
    if (item.typ === 'serie') {
      setLaedtFolgen(true);
      void ladeStaffeln(item)
        .then(setStaffeln)
        .catch(() => setStaffeln([]))
        .finally(() => setLaedtFolgen(false));
    }
  }, [item, tmdbKey]);

  if (!item) {
    return (
      <div data-ebene="player" className="fixed inset-0 z-10 flex flex-col items-start justify-center gap-3 bg-grund rand-sicher">
        <h1 className="text-4xl font-extrabold">Nicht gefunden</h1>
        <button type="button" className="knopf knopf-haupt" onClick={() => zurueck()}>
          Zurück
        </button>
      </div>
    );
  }

  const nurExtern = item.typ === 'film' && !item.streamUrl && item.extern?.dienst !== ARCHIVE_QUELLE;

  return (
    <div data-ebene="player" className="fixed inset-0 z-10 overflow-y-auto overscroll-contain bg-grund rand-sicher">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex items-center gap-3">
          <button type="button" aria-label="Zurück" className="balken flex h-11 w-11 items-center justify-center rounded-full bg-erhoben hover:bg-linie" onClick={() => zurueck()}>
            <Symbol name="zurueck" />
          </button>
          <button type="button" className="text-sm text-leise hover:text-text" onClick={() => geheZu('bibliothek')}>
            Bibliothek
          </button>
        </div>

        <div className="flex flex-col gap-6 md:flex-row">
          <div className="mx-auto w-40 shrink-0 overflow-hidden rounded-2xl bg-grund md:mx-0 md:w-56">
            <span className="block aspect-[2/3]">
              <Poster url={item.posterUrl} titel={item.titel} />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-extrabold md:text-4xl">{item.titel}</h1>
            {item.originalTitel && item.originalTitel !== item.titel && <p className="mt-0.5 text-leise">{item.originalTitel}</p>}
            <div className="mt-1.5">
              <Meta item={item} />
            </div>
            {item.genre.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.genre.map((g) => (
                  <span key={g} className="rounded-full bg-flaeche px-3 py-1 text-xs font-semibold">
                    {g}
                  </span>
                ))}
              </div>
            )}
            {item.beschreibung && <p className="mt-4 max-w-prose text-leise">{item.beschreibung}</p>}

            <div className="mt-5">
              {nurExtern && item.extern ? (
                <a href={item.extern.url} target="_blank" rel="noreferrer" className="knopf knopf-haupt">
                  Extern öffnen ↗
                </a>
              ) : item.typ === 'film' ? (
                <FilmKnopf item={item} />
              ) : laedtFolgen && !staffeln ? (
                <p className="text-leise">Folgen werden geladen …</p>
              ) : staffeln && staffeln.length ? (
                <FolgenListe item={item} staffeln={staffeln} />
              ) : (
                <p className="text-leise">Für diese Serie wurden keine Folgen gefunden.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
