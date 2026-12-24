import { type FormEvent, useRef, useState } from 'react';
import { Schalter } from '../komponenten/Auswahl';
import { Dialog } from '../komponenten/Dialog';
import { RiesenWarnung } from '../komponenten/RiesenWarnung';
import { XtreamDialog } from '../komponenten/XtreamDialog';
import { Seite } from '../komponenten/Seite';
import { resttage } from '../lib/xtream';
import { RIESEN_LISTE } from '../lib/vorschlaege';
import { hostVon } from '../lib/url';
import { fuegeUrlHinzu, importiereDatei, ladeQuelle, loescheQuelle, proxyBasis, setzeQuelleAktiv, useApp } from '../store';
import type { PlaylistSource } from '../types';

const datum = new Intl.DateTimeFormat('de', { dateStyle: 'medium', timeStyle: 'short' });

function QuellenZeile({ quelle }: { quelle: PlaylistSource }) {
  const laden = useApp((z) => z.laden[quelle.id]);
  const tv = useApp((z) => z.tv);
  const [frage, setFrage] = useState<'loeschen' | 'riesig' | null>(null);
  const basisStand = quelle.zuletztGeladen
    ? `${quelle.senderAnzahl.toLocaleString('de')} Sender, geladen am ${datum.format(quelle.zuletztGeladen)}`
    : 'Noch nicht geladen';
  const tage = quelle.xtream ? resttage({ ablauf: quelle.xtream.ablauf, status: quelle.xtream.status, maxVerbindungen: null, aktiveVerbindungen: null }) : null;
  const ablaufStand = quelle.xtream
    ? quelle.xtream.ablauf === null
      ? ' · Zugang unbegrenzt'
      : tage !== null && tage > 0
        ? ` · Zugang läuft in ${tage} ${tage === 1 ? 'Tag' : 'Tagen'} ab`
        : ' · Zugang abgelaufen'
    : '';
  const stand = basisStand + ablaufStand;
  const schalte = (aktiv: boolean): void => {
    if (aktiv && tv && quelle.url === RIESEN_LISTE) setFrage('riesig');
    else void setzeQuelleAktiv(quelle.id, aktiv);
  };
  return (
    <li className="rounded-3xl bg-flaeche px-5 py-1">
      <Schalter
        titel={quelle.name}
        hinweis={laden?.art === 'laedt' ? 'Wird geladen …' : `${quelle.dateiName ?? hostVon(quelle.url ?? '')}. ${stand}`}
        an={quelle.aktiv}
        setze={schalte}
      />
      {laden?.art === 'fehler' && (
        <p role="alert" className="pb-3 text-sm text-fehler">
          {laden.text}
        </p>
      )}
      {(quelle.aktiv || !quelle.vorschlag) && (
        <div className="flex flex-wrap gap-2 pb-3">
          {quelle.url && quelle.aktiv && (
            <button type="button" className="knopf" disabled={laden?.art === 'laedt'} onClick={() => void ladeQuelle(quelle.id)}>
              Neu laden
            </button>
          )}
          {laden?.art === 'fehler' && laden.grund && laden.grund !== 'offline' && proxyBasis() !== '' && (
            <button type="button" className="knopf" onClick={() => void ladeQuelle(quelle.id, { proxy: true })}>
              Über Proxy laden ({hostVon(proxyBasis())})
            </button>
          )}
          <button type="button" className="knopf" onClick={() => setFrage('loeschen')}>
            Löschen
          </button>
        </div>
      )}
      {frage === 'riesig' && (
        <RiesenWarnung schliessen={() => setFrage(null)} bestaetigen={() => void setzeQuelleAktiv(quelle.id, true)} />
      )}
      {frage === 'loeschen' && (
        <Dialog titel={`„${quelle.name}“ löschen?`} schliessen={() => setFrage(null)}>
          <p className="text-leise">Die Sender dieser Quelle verschwinden aus der Liste. Favoriten und Verlauf bleiben erhalten.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className="knopf" onClick={() => setFrage(null)}>
              Behalten
            </button>
            <button type="button" className="knopf text-fehler" onClick={() => loescheQuelle(quelle.id)}>
              Löschen
            </button>
          </div>
        </Dialog>
      )}
    </li>
  );
}

export function Quellen() {
  const quellen = useApp((z) => z.quellen);
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const datei = useRef<HTMLInputElement>(null);
  const [xtream, setXtream] = useState(false);

  const absenden = (e: FormEvent): void => {
    e.preventDefault();
    const problem = fuegeUrlHinzu(url, name);
    setFehler(problem);
    if (!problem) {
      setUrl('');
      setName('');
    }
  };
  const eigene = quellen.filter((q) => !q.vorschlag);
  const vorschlaege = quellen.filter((q) => q.vorschlag);

  return (
    <Seite titel="Quellen">
      <form onSubmit={absenden} noValidate className="mb-8 max-w-3xl">
        <h2 className="mb-2 text-xl font-bold">Playlist hinzufügen</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://beispiel.de/liste.m3u"
            aria-label="Adresse der M3U-Playlist"
            aria-invalid={fehler !== null}
            aria-describedby={fehler ? 'url-fehler' : undefined}
            autoCapitalize="none"
            autoCorrect="off"
            className="eingabe basis-72 md:flex-1"
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (freiwillig)"
            aria-label="Name der Quelle"
            className="eingabe basis-48 md:w-auto"
          />
          <button type="submit" className="knopf knopf-haupt">
            Hinzufügen
          </button>
        </div>
        {fehler && (
          <p id="url-fehler" role="alert" className="mt-2 text-fehler">
            {fehler}
          </p>
        )}
        <input
          ref={datei}
          type="file"
          accept=".m3u,.m3u8,audio/x-mpegurl,application/vnd.apple.mpegurl"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importiereDatei(f);
            e.target.value = '';
          }}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="knopf" onClick={() => datei.current?.click()}>
            M3U-Datei importieren
          </button>
          <button type="button" className="knopf" onClick={() => setXtream(true)}>
            Xtream-Zugang hinzufügen
          </button>
        </div>
      </form>
      {xtream && <XtreamDialog schliessen={() => setXtream(false)} />}

      {eigene.length > 0 && (
        <section aria-labelledby="eigene" className="mb-8">
          <h2 id="eigene" className="mb-2 text-2xl font-extrabold">
            Deine Quellen
          </h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {eigene.map((q) => (
              <QuellenZeile key={q.id} quelle={q} />
            ))}
          </ul>
        </section>
      )}

      {vorschlaege.length > 0 && (
        <section aria-labelledby="vorschlaege">
          <h2 id="vorschlaege" className="text-2xl font-extrabold">
            Vorschläge
          </h2>
          <p className="mb-3 max-w-prose text-leise">Öffentliche Listen aus freien Projekten. Schalte ein, was dich interessiert.</p>
          <ul className="grid items-start gap-2 md:grid-cols-2">
            {vorschlaege.map((q) => (
              <QuellenZeile key={q.id} quelle={q} />
            ))}
          </ul>
        </section>
      )}
    </Seite>
  );
}
