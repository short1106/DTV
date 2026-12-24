import { Dialog } from './Dialog';

export function RiesenWarnung({ bestaetigen, schliessen }: { bestaetigen: () => void; schliessen: () => void }) {
  return (
    <Dialog titel="Sehr große Liste" schliessen={schliessen}>
      <p className="text-leise">
        „Alle Sender weltweit“ enthält rund 10.000 Sender. Auf einem TV-Gerät dauert das Laden lange und die App kann träge werden.
        Einzelne Länder oder Themen laufen deutlich flüssiger.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="knopf knopf-haupt" onClick={schliessen}>
          Lieber nicht
        </button>
        <button
          type="button"
          className="knopf"
          onClick={() => {
            schliessen();
            bestaetigen();
          }}
        >
          Trotzdem aktivieren
        </button>
      </div>
    </Dialog>
  );
}
