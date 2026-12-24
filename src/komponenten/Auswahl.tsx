import { useId } from 'react';

interface Props<T extends string> {
  titel: string;
  hinweis?: string;
  wert: T;
  optionen: readonly (readonly [T, string])[];
  setze: (wert: T) => void;
}

/** Knopfgruppe statt <select>: funktioniert mit der Fernbedienung ohne Systemdialog. */
export function Auswahl<T extends string>({ titel, hinweis, wert, optionen, setze }: Props<T>) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="py-3">
      <h3 id={id} className="font-semibold">
        {titel}
      </h3>
      {hinweis && <p className="mt-0.5 max-w-prose text-sm text-leise">{hinweis}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {optionen.map(([w, text]) => (
          <button key={w} type="button" aria-pressed={w === wert} className="knopf" onClick={() => setze(w)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Schalter({ titel, hinweis, an, setze }: { titel: string; hinweis?: string; an: boolean; setze: (an: boolean) => void }) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={an}
      aria-labelledby={id}
      aria-describedby={hinweis ? `${id}-h` : undefined}
      onClick={() => setze(!an)}
      className="flex w-full items-center gap-4 rounded-lg py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span id={id} className="block font-semibold">
          {titel}
        </span>
        {hinweis && (
          <span id={`${id}-h`} className="mt-0.5 block max-w-prose text-sm text-leise">
            {hinweis}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${an ? 'bg-akzent' : 'bg-linie'}`}
      >
        <span className={`h-5 w-5 rounded-full transition-transform ${an ? 'translate-x-5 bg-grund' : 'bg-text'}`} />
      </span>
    </button>
  );
}
