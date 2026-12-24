import { useCallback, useEffect, useRef, useState } from 'react';
import { Symbol } from '../komponenten/Symbol';
import { useUebersetzer } from '../komponenten/Uebersetzer';
import { ARCHIVE_QUELLE } from '../lib/vod/archive';
import { SPRACHEN } from '../lib/uebersetzer/sprachen';
import { FEHLERTEXT, type FehlerArt } from '../lib/netz';
import { spieleVod, zurueck } from '../lib/navigation';
import { starteWiedergabe } from '../lib/wiedergabe';
import { ladeStaffeln, lies, loeseVodStream, merkeVodFortschritt, proxyBasis, reichereVodAn, setzeEinstellungen, useApp, vodFortschritt, vodSchluessel } from '../store';
import type { UebersetzerModus, VodFolge, VodItem } from '../types';

function zeit(sek: number): string {
  if (!Number.isFinite(sek)) return '0:00';
  const s = Math.floor(sek % 60);
  const m = Math.floor(sek / 60) % 60;
  const h = Math.floor(sek / 3600);
  const mm = `${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`;
  return h ? `${h}:${mm}` : mm;
}

/** Alle Folgen einer Serie in Reihenfolge, über alle Staffeln. */
function alleFolgen(item: VodItem): VodFolge[] {
  return (item.staffeln ?? []).flatMap((s) => s.folgen);
}

type Phase = { art: 'laedt' } | { art: 'spielt' } | { art: 'fehler'; grund: FehlerArt } | { art: 'extern' };

export function VodPlayer({ vodId, folgeId }: { vodId: string; folgeId: string | null }) {
  const item = useApp((z) => z.vod.items.find((i) => i.id === vodId) ?? null);
  const video = useRef<HTMLVideoElement | null>(null);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const [phase, setPhase] = useState<Phase>({ art: 'laedt' });
  const [bereitFolgen, setBereitFolgen] = useState(false);
  const [resume, setResume] = useState<number | null>(null);
  const [dauer, setDauer] = useState(0);
  const [stand, setStand] = useState(0);
  const [laeuft, setLaeuft] = useState(true);
  const [panelOffen, setPanelOffen] = useState(false);
  const uModus = useApp((z) => z.einstellungen.uebersetzerModus);
  const uSprache = useApp((z) => z.einstellungen.uebersetzerSprache);
  const ueb = useUebersetzer(videoEl, uModus, uSprache);
  const liveAn = uModus === 'live';

  // Serienfolgen sicherstellen.
  useEffect(() => {
    if (!item) return;
    if (item.typ !== 'serie' || item.staffeln) {
      setBereitFolgen(true);
      return;
    }
    void ladeStaffeln(item)
      .catch(() => undefined)
      .finally(() => setBereitFolgen(true));
  }, [item]);

  const folge = item && folgeId ? alleFolgen(item).find((f) => f.id === folgeId) ?? null : null;
  const folgen = item ? alleFolgen(item) : [];
  const index = folge ? folgen.findIndex((f) => f.id === folge.id) : -1;
  const naechste = index >= 0 ? folgen[index + 1] ?? null : null;
  const vorige = index > 0 ? folgen[index - 1] ?? null : null;
  const schluessel = item ? vodSchluessel(item, folge) : '';

  const merke = useCallback(() => {
    const v = video.current;
    if (!item || !v || !v.currentTime) return;
    merkeVodFortschritt(item, folge, v.currentTime, v.duration || 0);
  }, [item, folge]);

  // Metadaten für TMDB (Titel/Poster für „Weiterschauen").
  useEffect(() => {
    if (item && lies().einstellungen.tmdbKey.trim() && !item.posterUrl) void reichereVodAn(item);
  }, [item]);

  // Stream auflösen und starten.
  useEffect(() => {
    const v = video.current;
    if (!item || !bereitFolgen || !v) return;
    if (item.typ === 'serie' && !folge) {
      setPhase({ art: 'fehler', grund: 'format' });
      return;
    }
    let stoppe: (() => void) | null = null;
    let abbruch = false;
    const gespeichert = vodFortschritt(schluessel);
    setPhase({ art: 'laedt' });

    // Live-Übersetzung muss die Tonspur auslesen – das geht nur CORS-sauber über den Proxy.
    const kannCors = liveAn && proxyBasis() !== '';
    v.crossOrigin = kannCors ? 'anonymous' : null;

    void loeseVodStream(item, folge ?? undefined).then((url) => {
      if (abbruch) return;
      if (!url) {
        setPhase({ art: 'extern' });
        return;
      }
      stoppe = starteWiedergabe(v, url, {
        proxyBasis: proxyBasis() || null,
        proxyErzwingen: kannCors || lies().einstellungen.proxyAktiv,
        qualitaet: lies().einstellungen.bevorzugteQualitaet,
        beiFehler: (grund) => {
          if (!abbruch) setPhase({ art: 'fehler', grund });
        },
      });
    });

    const beiMeta = (): void => {
      setDauer(v.duration || 0);
      const ab = gespeichert?.sekunde ?? 0;
      if (ab > 30 && (v.duration === 0 || ab < v.duration * 0.95)) setResume(ab);
      else void v.play().catch(() => undefined);
    };
    const beiSpiel = (): void => {
      setPhase({ art: 'spielt' });
      setLaeuft(true);
    };
    const beiZeit = (): void => setStand(v.currentTime);
    const beiPause = (): void => setLaeuft(false);
    const beiEnde = (): void => {
      merke();
      if (item.typ === 'serie' && naechste) spieleVod(item.id, naechste.id);
    };
    v.addEventListener('loadedmetadata', beiMeta);
    v.addEventListener('playing', beiSpiel);
    v.addEventListener('timeupdate', beiZeit);
    v.addEventListener('pause', beiPause);
    v.addEventListener('ended', beiEnde);
    const uhr = setInterval(merke, 10_000);

    return () => {
      abbruch = true;
      clearInterval(uhr);
      merke();
      v.removeEventListener('loadedmetadata', beiMeta);
      v.removeEventListener('playing', beiSpiel);
      v.removeEventListener('timeupdate', beiZeit);
      v.removeEventListener('pause', beiPause);
      v.removeEventListener('ended', beiEnde);
      stoppe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, bereitFolgen, schluessel, liveAn]);

  if (!item) {
    return (
      <div data-ebene="player" className="fixed inset-0 z-10 flex flex-col items-start justify-center gap-3 bg-grund rand-sicher">
        <h1 className="text-4xl font-extrabold">Nicht gefunden</h1>
        <button type="button" data-start className="knopf knopf-haupt" onClick={() => zurueck()}>
          Zurück
        </button>
      </div>
    );
  }

  const titel = folge ? `${item.titel} – ${folge.titel}` : item.titel;
  const spiele = (): void => void video.current?.play().catch(() => undefined);
  const springe = (d: number): void => {
    const v = video.current;
    if (v) v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + d));
  };
  const starteVonResume = (ab: number | null): void => {
    const v = video.current;
    if (v && ab) v.currentTime = ab;
    setResume(null);
    spiele();
  };

  return (
    <div data-ebene="player" className="fixed inset-0 z-10 flex flex-col gap-3 overflow-hidden bg-grund rand-sicher">
      <div className="flex items-center gap-4">
        <button type="button" aria-label="Zurück" className="balken flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center rounded-full bg-erhoben hover:bg-linie" onClick={() => zurueck()}>
          <Symbol name="zurueck" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-2xl font-extrabold md:text-3xl">{titel}</h1>
        {item.typ === 'serie' && (
          <div className="flex gap-2 max-md:hidden">
            <button type="button" className="knopf" disabled={!vorige} onClick={() => vorige && spieleVod(item.id, vorige.id)}>
              Vorige
            </button>
            <button type="button" className="knopf" disabled={!naechste} onClick={() => naechste && spieleVod(item.id, naechste.id)}>
              Nächste Folge
            </button>
          </div>
        )}
        <div className="relative">
          <button
            type="button"
            aria-pressed={uModus !== 'aus'}
            aria-expanded={panelOffen}
            className={`knopf ${uModus !== 'aus' ? 'bg-akzent text-grund' : ''}`}
            onClick={() => setPanelOffen((o) => !o)}
          >
            Übersetzen
          </button>
          {panelOffen && (
            <UebersetzerPanel
              modus={uModus}
              sprache={uSprache}
              status={ueb.status}
              meldung={ueb.meldung}
              proxyDa={proxyBasis() !== ''}
              setzeModus={(m) => setzeEinstellungen({ uebersetzerModus: m })}
              setzeSprache={(c) => setzeEinstellungen({ uebersetzerSprache: c })}
              schliesse={() => setPanelOffen(false)}
            />
          )}
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <video
          ref={(el) => {
            video.current = el;
            setVideoEl(el);
          }}
          playsInline
          className="h-full w-full rounded-2xl bg-black"
        />

        {uModus !== 'aus' && ueb.untertitel && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
            <p className="rein max-w-3xl rounded-lg bg-black/75 px-4 py-2 text-center text-lg font-semibold leading-snug md:text-2xl">
              {ueb.untertitel}
            </p>
          </div>
        )}
        {uModus !== 'aus' && ueb.meldung && (
          <div className="pointer-events-none absolute left-3 top-3 max-w-[70%] rounded-full bg-black/70 px-3 py-1 text-xs">{ueb.meldung}</div>
        )}

        {phase.art === 'laedt' && !resume && (
          <div className="absolute inset-0 flex items-center justify-center" aria-busy="true">
            <p className="rein rounded-full bg-black/70 px-5 py-2 font-semibold">Wird geladen …</p>
          </div>
        )}

        {resume !== null && (
          <div role="dialog" aria-label="Weiterschauen" className="absolute inset-0 flex items-center justify-center bg-black/60">
            <div className="rein max-w-sm rounded-3xl bg-flaeche p-6">
              <h2 className="text-2xl font-extrabold">Weiterschauen?</h2>
              <p className="mt-1 text-leise">Du warst bei {zeit(resume)}.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" data-start className="knopf knopf-haupt" onClick={() => starteVonResume(resume)}>
                  Ab {zeit(resume)} weiter
                </button>
                <button type="button" className="knopf" onClick={() => starteVonResume(0)}>
                  Von vorn
                </button>
              </div>
            </div>
          </div>
        )}

        {phase.art === 'fehler' && <VodFehler grund={phase.grund} item={item} />}
        {phase.art === 'extern' && <VodExternHinweis item={item} />}
      </div>

      {(phase.art === 'spielt' || phase.art === 'laedt') && resume === null && (
        <div className="flex items-center gap-3">
          <button type="button" aria-label={laeuft ? 'Pause' : 'Abspielen'} data-start className="balken flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center rounded-full bg-akzent text-grund" onClick={() => (laeuft ? video.current?.pause() : spiele())}>
            <Symbol name={laeuft ? 'pause' : 'play'} gefuellt={!laeuft} className="h-7 w-7" />
          </button>
          <button type="button" aria-label="10 Sekunden zurück" className="knopf" onClick={() => springe(-10)}>
            −10s
          </button>
          <span className="tabular-nums text-sm text-leise">{zeit(stand)}</span>
          <input
            type="range"
            aria-label="Position"
            min={0}
            max={dauer || 0}
            value={Math.min(stand, dauer || 0)}
            onChange={(e) => {
              const v = video.current;
              if (v) v.currentTime = Number(e.target.value);
            }}
            className="min-w-0 flex-1 accent-akzent"
          />
          <span className="tabular-nums text-sm text-leise">{zeit(dauer)}</span>
          <button type="button" aria-label="10 Sekunden vor" className="knopf" onClick={() => springe(10)}>
            +10s
          </button>
        </div>
      )}
    </div>
  );
}

function UebersetzerPanel({
  modus,
  sprache,
  status,
  meldung,
  proxyDa,
  setzeModus,
  setzeSprache,
  schliesse,
}: {
  modus: UebersetzerModus;
  sprache: string;
  status: string;
  meldung: string | null;
  proxyDa: boolean;
  setzeModus: (m: UebersetzerModus) => void;
  setzeSprache: (c: string) => void;
  schliesse: () => void;
}) {
  const optionen: [UebersetzerModus, string][] = [
    ['aus', 'Aus'],
    ['untertitel', 'Untertitel übersetzen'],
    ['live', 'Live mithören (Beta)'],
  ];
  return (
    <div role="dialog" aria-label="Übersetzer" className="absolute right-0 top-[3.5rem] z-10 w-72 rounded-2xl bg-flaeche p-4 shadow-xl ring-1 ring-white/10">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">Auto-Übersetzer</h3>
        <button type="button" aria-label="Schließen" className="text-leise hover:text-text" onClick={schliesse}>
          ✕
        </button>
      </div>
      <div role="group" aria-label="Modus" className="mt-3 flex flex-col gap-1.5">
        {optionen.map(([m, text]) => (
          <button key={m} type="button" aria-pressed={modus === m} className={`knopf justify-start ${modus === m ? 'bg-akzent text-grund' : ''}`} onClick={() => setzeModus(m)}>
            {text}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-semibold">
        Zielsprache
        <select value={sprache} onChange={(e) => setzeSprache(e.target.value)} className="eingabe mt-1 w-full">
          {SPRACHEN.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {modus === 'live' && !proxyDa && (
        <p className="mt-2 text-xs text-leise">Live braucht den Stream-Proxy (Einstellungen), sonst ist die Tonspur nicht lesbar.</p>
      )}
      {modus !== 'aus' && (
        <p className="mt-2 text-xs text-leise">
          {status === 'laedt' ? (meldung ?? 'Modell wird geladen …') : status === 'fehler' ? (meldung ?? 'Fehler') : 'Läuft auf dem Gerät. Erster Start lädt ein Modell (~100–300 MB).'}
        </p>
      )}
    </div>
  );
}

function VodFehler({ grund, item }: { grund: FehlerArt; item: VodItem }) {
  const knopf = useRef<HTMLButtonElement>(null);
  useEffect(() => knopf.current?.focus(), []);
  const { titel, text } = FEHLERTEXT[grund];
  const externUrl = item.extern?.dienst === ARCHIVE_QUELLE ? `https://archive.org/details/${item.extern.url}` : item.extern?.url;
  return (
    <div role="alert" className="absolute inset-0 flex items-center justify-center bg-black/70">
      <div className="max-w-md rounded-3xl bg-flaeche p-6">
        <h2 className="text-2xl font-extrabold">{titel}</h2>
        <p className="mt-2 text-leise">{text}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button ref={knopf} type="button" className="knopf knopf-haupt" onClick={() => zurueck()}>
            Zurück
          </button>
          {externUrl && (
            <a href={externUrl} target="_blank" rel="noreferrer" className="knopf">
              Extern öffnen ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function VodExternHinweis({ item }: { item: VodItem }) {
  const url = item.extern?.dienst === ARCHIVE_QUELLE ? `https://archive.org/details/${item.extern.url}` : item.extern?.url;
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/70">
      <div className="max-w-md rounded-3xl bg-flaeche p-6">
        <h2 className="text-2xl font-extrabold">Kein direkter Stream</h2>
        <p className="mt-2 text-leise">Dieser Titel ließ sich nicht direkt laden. Du kannst ihn extern ansehen.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" data-start className="knopf knopf-haupt" onClick={() => zurueck()}>
            Zurück
          </button>
          {url && (
            <a href={url} target="_blank" rel="noreferrer" className="knopf">
              Extern öffnen ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
