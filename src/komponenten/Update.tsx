import { APP_VERSION, installiereUpdate, sucheUpdate, useUpdate } from '../lib/update';

function UpdateKnopf() {
  const stand = useUpdate();
  if (stand.art === 'laedt') return <p role="status">Update wird geladen: {stand.prozent} %</p>;
  if (stand.art !== 'bereit') return null;
  return (
    <>
      <button type="button" className="knopf knopf-haupt" onClick={() => void installiereUpdate()}>
        Jetzt aktualisieren
      </button>
      {stand.hinweis && (
        <p role="status" className="basis-full text-sm text-warnung">
          {stand.hinweis}
        </p>
      )}
    </>
  );
}

/** Erscheint auf der Startseite nur, wenn es etwas zu tun gibt. */
export function UpdateHinweis() {
  const stand = useUpdate();
  if (stand.art !== 'bereit' && stand.art !== 'laedt') return null;
  return (
    <section aria-label="Update" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-akzent-tief p-4">
      <p className="min-w-0 flex-1 basis-56">
        <strong>{stand.art === 'bereit' && stand.version ? `Version ${stand.version} ist da.` : 'Eine neue Version ist da.'}</strong>{' '}
        Favoriten und Einstellungen bleiben erhalten.
      </p>
      <UpdateKnopf />
    </section>
  );
}

export function UpdateBereich() {
  const stand = useUpdate();
  const text = {
    ruhe: stand.art === 'ruhe' && stand.geprueft ? 'Du hast die neueste Version.' : 'Dulidan TV sucht von selbst nach neuen Versionen.',
    sucht: 'Suche läuft …',
    bereit: 'Eine neue Version ist da.',
    laedt: '',
    fehler: stand.art === 'fehler' ? stand.text : '',
  }[stand.art];
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="status" className="min-w-0 flex-1 basis-56 text-leise">
        Installiert ist Version {APP_VERSION}. {text}
      </p>
      {stand.art === 'bereit' || stand.art === 'laedt' ? (
        <UpdateKnopf />
      ) : (
        <button type="button" className="knopf" disabled={stand.art === 'sucht'} onClick={() => void sucheUpdate()}>
          Nach Updates suchen
        </button>
      )}
    </div>
  );
}
