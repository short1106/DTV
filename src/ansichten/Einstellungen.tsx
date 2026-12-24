import { type FormEvent, useState } from 'react';
import { Auswahl, Schalter } from '../komponenten/Auswahl';
import { Seite } from '../komponenten/Seite';
import { UpdateBereich } from '../komponenten/Update';
import { PROXY_AUSWAHL, QUELL_REPOS } from '../lib/vorschlaege';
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
          Proxy
        </h2>
        <Schalter
          titel="Alles über den Proxy laden"
          hinweis="Umgeht Sperren des Browsers (CORS). Der Betreiber des Proxys sieht, welche Listen und Sender du öffnest."
          an={e.proxyAktiv}
          setze={(proxyAktiv) => setzeEinstellungen({ proxyAktiv })}
        />
        <Auswahl
          titel="Öffentliche Proxys"
          hinweis="Fremde Dienste ohne Gewähr. Fällt einer aus, nimm einen anderen."
          wert={e.proxyUrl}
          optionen={PROXY_AUSWAHL.map((p) => [p.url, p.name] as const)}
          setze={(proxyUrl) => setzeEinstellungen({ proxyUrl })}
        />
        <p className="mb-3 max-w-prose text-sm text-leise">
          Oder eine eigene Adresse. {'{url}'} steht für die Zieladresse.
        </p>
        <AdressFeld
          label="Adresse des Proxys"
          wert={e.proxyUrl}
          platzhalter="https://mein-proxy.de/?url={url}"
          speichere={(proxyUrl) => {
            setzeEinstellungen({ proxyUrl });
            melde('Proxy gespeichert');
          }}
        />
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
