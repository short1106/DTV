import { useMemo, useState } from 'react';
import { SenderListe } from '../komponenten/SenderListe';
import { sucheSender } from '../lib/text';
import { useVerzoegert } from '../lib/verzoegert';
import { useApp } from '../store';

export function Suche() {
  const alle = useApp((z) => z.sender);
  const ausblenden = useApp((z) => z.einstellungen.toteAusblenden);
  const [eingabe, setEingabe] = useState('');
  const suche = useVerzoegert(eingabe).trim();
  const treffer = useMemo(
    () => (suche ? sucheSender(alle, suche).filter((s) => !ausblenden || s.status !== 'tot') : []),
    [alle, ausblenden, suche],
  );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <h1 className="rein mb-3 text-4xl font-extrabold md:text-5xl">Suche</h1>
      <input
        type="search"
        data-start
        value={eingabe}
        onChange={(e) => setEingabe(e.target.value)}
        placeholder="Sendername oder Gruppe"
        aria-label="Sender suchen"
        className="eingabe mb-3 !min-h-[3.25rem] shrink-0 text-lg"
      />
      <p role="status" className="mb-2 min-h-[1.5rem] text-leise">
        {suche
          ? treffer.length
            ? `${treffer.length.toLocaleString('de')} Treffer`
            : `Nichts gefunden für „${suche}“. Prüfe die Schreibweise oder aktiviere weitere Quellen.`
          : `Durchsucht ${alle.length.toLocaleString('de')} Sender.`}
      </p>
      <SenderListe sender={treffer} suche={suche} label="Suchergebnisse" stand={suche} />
    </div>
  );
}
