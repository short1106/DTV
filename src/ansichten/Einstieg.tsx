import { useState } from 'react';
import { Schalter } from '../komponenten/Auswahl';
import { Wortmarke } from '../komponenten/Marke';
import { RiesenWarnung } from '../komponenten/RiesenWarnung';
import { geheZu } from '../lib/navigation';
import { RIESEN_LISTE } from '../lib/vorschlaege';
import { setzeEinstellungen, setzeQuelleAktiv, useApp } from '../store';

export function Hinweis() {
  return (
    <main className="rand-sicher hoehe flex flex-col items-start justify-center overflow-y-auto">
      <div className="mx-auto max-w-2xl">
        <Wortmarke className="mb-8 text-2xl" />
        <h1 className="text-5xl font-extrabold leading-none md:text-6xl">Bevor es losgeht</h1>
        <ul className="mt-6 space-y-4 text-lg">
          <li>Dulidan TV speichert keine Videos und bietet selbst keine Sender an.</li>
          <li>Alle Streams kommen aus den Quellen, die du auswählst oder hinzufügst. Du bist dafür verantwortlich, dass du sie nutzen darfst.</li>
          <li>Es gibt keine Gewähr, dass ein Sender verfügbar ist oder bleibt.</li>
        </ul>
        <button type="button" data-start className="knopf knopf-haupt mt-8" onClick={() => setzeEinstellungen({ hinweisGelesen: true })}>
          Verstanden
        </button>
      </div>
    </main>
  );
}

export function Onboarding() {
  const quellen = useApp((z) => z.quellen);
  const tv = useApp((z) => z.tv);
  const [gewaehlt, setGewaehlt] = useState<ReadonlySet<string>>(new Set());
  const [warnung, setWarnung] = useState<string | null>(null);

  const schalte = (id: string, an: boolean): void => {
    const neu = new Set(gewaehlt);
    if (an) neu.add(id);
    else neu.delete(id);
    setGewaehlt(neu);
  };
  const fertig = (ziel: 'sender' | 'quellen' | 'start'): void => {
    for (const id of gewaehlt) void setzeQuelleAktiv(id, true);
    setzeEinstellungen({ onboardingFertig: true });
    // Browser dürfen selten genutzte Daten löschen. Favoriten sollen das überstehen.
    void navigator.storage?.persist?.();
    geheZu(ziel);
  };

  return (
    <main className="rand-sicher hoehe flex flex-col">
      <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col">
        <h1 className="text-4xl font-extrabold md:text-5xl">Was möchtest du schauen?</h1>
        <p className="mt-2 max-w-prose text-leise">
          Dulidan TV kommt ohne Sender. Wähle öffentliche Listen aus oder füge gleich deine eigene Playlist hinzu. Du kannst das später
          jederzeit ändern.
        </p>
        <ul data-gruppe className="my-5 grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto p-1 md:grid-cols-2">
          {quellen
            .filter((q) => q.vorschlag)
            .map((q) => (
              <li key={q.id} className="rounded-3xl bg-flaeche px-5">
                <Schalter
                  titel={q.name}
                  {...(q.url === RIESEN_LISTE ? { hinweis: 'Rund 10.000 Sender, lädt länger' } : {})}
                  an={gewaehlt.has(q.id)}
                  setze={(an) => (an && tv && q.url === RIESEN_LISTE ? setWarnung(q.id) : schalte(q.id, an))}
                />
              </li>
            ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="knopf knopf-haupt" disabled={!gewaehlt.size} onClick={() => fertig('sender')}>
            {gewaehlt.size ? `${gewaehlt.size} ${gewaehlt.size === 1 ? 'Liste' : 'Listen'} laden` : 'Liste auswählen'}
          </button>
          <button type="button" className="knopf" onClick={() => fertig('quellen')}>
            Eigene Playlist hinzufügen
          </button>
          <button type="button" className="knopf" onClick={() => fertig('start')}>
            Überspringen
          </button>
        </div>
      </div>
      {warnung && <RiesenWarnung schliessen={() => setWarnung(null)} bestaetigen={() => schalte(warnung, true)} />}
    </main>
  );
}
