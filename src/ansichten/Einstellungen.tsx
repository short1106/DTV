import { type FormEvent, useState } from 'react';
import { Auswahl, Schalter } from '../komponenten/Auswahl';
import { Seite } from '../komponenten/Seite';
import { UpdateBereich } from '../komponenten/Update';
import { QUELL_REPOS } from '../lib/vorschlaege';
import { testeProxy } from '../lib/proxy';
import { aktualisiereEpg, leereVerlauf, melde, setzeEinstellungen, useApp } from '../store';

function AdressFeld({ label, wert, platzhalter, speichere }: { label: string; wert: string; platzhalter: string; speichere: (w: string) => void }) {
  const [text, setText] = useState(wert);
  const [stand, setStand] = useState(wert);
  // Von außen geändert (z. B. Proxy aus der Liste gewählt)
  if (stand !== wert) {
    setStand(wert);
    setText(wert);
  }
  const absenden = (e: FormEvent): void => {
    e.preventDefault();
    const sauber = text.trim();
    if (sauber && !/^https?:\/\/[^\s]+$/i.test(sauber)) return melde('Die Adresse muss mit https:// oder http:// beginnen.');
    speichere(sauber);
  };
  return (
    <form onSubmit={absenden} noValidate className="flex max-w-2xl flex-wrap gap-2">
      <input
        type="url"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={label}
        placeholder={platzhalter}
        autoCapitalize="none"
        className="eingabe min-w-0 flex-1 basis-60"
      />
      <button type="submit" className="knopf">
        Speichern
      </button>
    </form>
  );
}

/** Freitextfeld (ohne URL-Prüfung), z. B. für den TMDB-Schlüssel. */
function TextFeld({ label, wert, platzhalter, speichere }: { label: string; wert: string; platzhalter: string; speichere: (w: string) => void }) {
  const [text, setText] = useState(wert);
  const [stand, setStand] = useState(wert);
  if (stand !== wert) {
    setStand(wert);
    setText(wert);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        speichere(text.trim());
      }}
      className="flex max-w-2xl flex-wrap gap-2"
    >
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={label}
        placeholder={platzhalter}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        className="eingabe min-w-0 flex-1 basis-60"
      />
      <button type="submit" className="knopf">
        Speichern
      </button>
    </form>
  );
}

const ABSCHNITT = 'mb-6 rounded-3xl bg-flaeche px-5 py-4';

export function Einstellungen() {
  const e = useApp((z) => z.einstellungen);
  const epgStatus = useApp((z) => z.epgStatus);
  const epgSender = useApp((z) => z.epg.size);
  return (
    <Seite titel="Einstellungen">
      <section aria-labelledby="e-update" className={ABSCHNITT}>
        <h2 id="e-update" className="text-2xl font-extrabold">
          Updates
        </h2>
        <UpdateBereich />
      </section>

      <section aria-labelledby="e-wiedergabe" className={ABSCHNITT}>
        <h2 id="e-wiedergabe" className="text-2xl font-extrabold">
          Wiedergabe
        </h2>
        <Schalter
          titel="Automatisch abspielen"
          hinweis="Der Sender startet, sobald du ihn öffnest."
          an={e.autoplay}
          setze={(autoplay) => setzeEinstellungen({ autoplay })}
        />
        <Schalter
          titel="Livebild auf der Startseite"
          hinweis="Zeigt den gewählten Sender stumm im großen Fernseher, höchstens drei Minuten. Nicht bei Xtream-Zugängen und nicht über Mobilfunk."
          an={e.liveVorschau}
          setze={(liveVorschau) => setzeEinstellungen({ liveVorschau })}
        />
        <Auswahl
          titel="Bevorzugte Qualität"
          hinweis="Höchstens diese Auflösung. Hilft bei langsamem Internet und spart Daten."
          wert={e.bevorzugteQualitaet}
          optionen={[
            ['auto', 'Automatisch'],
            ['1080', '1080p'],
            ['720', '720p'],
            ['480', '480p'],
          ]}
          setze={(bevorzugteQualitaet) => setzeEinstellungen({ bevorzugteQualitaet })}
        />
      </section>

      <section aria-labelledby="e-anzeige" className={ABSCHNITT}>
        <h2 id="e-anzeige" className="text-2xl font-extrabold">
          Anzeige
        </h2>
        <Auswahl
          titel="TV-Modus"
          hinweis="Große Schrift, Rand für Fernseher und Bedienung mit der Fernbedienung."
          wert={e.tvModus}
          optionen={[
            ['auto', 'Automatisch'],
            ['an', 'An'],
            ['aus', 'Aus'],
          ]}
          setze={(tvModus) => setzeEinstellungen({ tvModus })}
        />
        <Schalter
          titel="Nicht erreichbare Sender ausblenden"
          an={e.toteAusblenden}
          setze={(toteAusblenden) => setzeEinstellungen({ toteAusblenden })}
        />
        <Schalter
          titel="Sender im Hintergrund prüfen"
          hinweis="Fragt nach dem Start bis zu 300 Sender kurz an, jeden höchstens einmal am Tag. Dabei sehen deren Server deine IP-Adresse."
          an={e.autoPruefung}
          setze={(autoPruefung) => setzeEinstellungen({ autoPruefung })}
        />
      </section>

      <section aria-labelledby="e-epg" className={ABSCHNITT}>
        <h2 id="e-epg" className="text-2xl font-extrabold">
          Programmführer
        </h2>
        <p className="mb-3 mt-1 max-w-prose text-sm text-leise">
          Adresse einer XMLTV-Datei (.xml oder .xml.gz). Dann siehst du, was gerade läuft.
        </p>
        <AdressFeld
          label="Adresse des Programmführers"
          wert={e.epgUrl}
          platzhalter="https://beispiel.de/guide.xml.gz"
          speichere={(epgUrl) => {
            setzeEinstellungen({ epgUrl });
            void aktualisiereEpg();
          }}
        />
        <p role="status" className={`mt-2 text-sm ${epgStatus.fehler ? 'text-fehler' : 'text-leise'}`}>
          {epgStatus.laedt
            ? 'Programm wird geladen …'
            : (epgStatus.fehler ?? (epgStatus.geladen ? `Programm für ${epgSender} deiner Sender gefunden.` : ''))}
        </p>
      </section>

      <section aria-labelledby="e-proxy" className={ABSCHNITT}>
        <h2 id="e-proxy" className="text-2xl font-extrabold">
          Stream-Proxy
        </h2>
        <Schalter
          titel="Streams über den Proxy laden"
          hinweis="Spielt gesperrte Sender (CORS/403) über deinen eigenen Cloudflare-Worker. Auch ohne Schalter springt der Proxy bei einem gesperrten Sender automatisch ein."
          an={e.proxyAktiv}
          setze={(proxyAktiv) => setzeEinstellungen({ proxyAktiv })}
        />
        <p className="mb-3 max-w-prose text-sm text-leise">
          Adresse deines Workers (siehe README, Abschnitt Stream-Proxy). Der Proxy speichert nichts.
        </p>
        <AdressFeld
          label="Adresse des Stream-Proxys"
          wert={e.proxyUrl}
          platzhalter="https://dulidan-tv-proxy.deinname.workers.dev"
          speichere={(proxyUrl) => {
            setzeEinstellungen({ proxyUrl });
            if (!proxyUrl) return melde('Proxy entfernt.');
            melde('Teste Verbindung …');
            void testeProxy(proxyUrl).then((r) => melde(r.meldung));
          }}
        />
      </section>

      <section aria-labelledby="e-bib" className={ABSCHNITT}>
        <h2 id="e-bib" className="text-2xl font-extrabold">
          Bibliothek (Filme & Serien)
        </h2>
        <Schalter
          titel="Internet Archive"
          hinweis="Gemeinfreie Filme (öffentlich zugänglich). Läuft auch ohne eigenen Zugang."
          an={e.vodArchive}
          setze={(vodArchive) => setzeEinstellungen({ vodArchive })}
        />
        <Schalter
          titel="Öffentlich-rechtliche Mediatheken"
          hinweis="Filme und Sendungen aus ARD, ZDF & Co. (MediathekViewWeb). DRM-frei."
          an={e.vodMediathek}
          setze={(vodMediathek) => setzeEinstellungen({ vodMediathek })}
        />
        <p className="mb-3 mt-4 max-w-prose text-sm text-leise">
          TMDB-Schlüssel (optional): reichert Titel um Poster, Beschreibung und Genre an. Ohne Schlüssel bleibt alles beim Stand der Quelle.
          Es werden nur Titel und Jahr gesendet.
        </p>
        <TextFeld
          label="TMDB-API-Schlüssel"
          wert={e.tmdbKey}
          platzhalter="v3-API-Key von themoviedb.org"
          speichere={(tmdbKey) => {
            setzeEinstellungen({ tmdbKey });
            melde(tmdbKey ? 'TMDB-Schlüssel gespeichert' : 'TMDB-Schlüssel entfernt');
          }}
        />
        <p className="mt-1 text-xs text-leise">
          Xtream-VOD erscheint automatisch, sobald ein Xtream-Zugang aktiv ist.
        </p>
      </section>

      <section aria-labelledby="e-ueber" className={ABSCHNITT}>
        <h2 id="e-ueber" className="text-2xl font-extrabold">
          Rechtliches und Daten
        </h2>
        <p className="mt-2 max-w-prose text-leise">
          Dulidan TV speichert keine Videos. Alle Streams kommen aus den Quellen, die du selbst aktivierst. Es gibt keine Gewähr, dass ein
          Sender verfügbar ist.
        </p>
        <p className="mt-3 max-w-prose text-leise">Die vorgeschlagenen Listen stammen aus diesen Projekten:</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {QUELL_REPOS.map(([name, url]) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noreferrer" className="knopf">
                {name}
              </a>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="knopf mt-4"
          onClick={() => {
            leereVerlauf();
            melde('Verlauf gelöscht');
          }}
        >
          Verlauf löschen
        </button>
      </section>
    </Seite>
  );
}
