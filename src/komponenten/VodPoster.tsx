import { useState } from 'react';
import type { VodItem } from '../types';

/** Posterbild mit sanftem Platzhalter, wenn es keins gibt oder es nicht lädt. */
export function Poster({ url, titel, className = '' }: { url: string | null; titel: string; className?: string }) {
  const [fehler, setFehler] = useState(false);
  if (!url || fehler) {
    return (
      <span className={`flex items-center justify-center bg-erhoben p-3 text-center ${className}`}>
        <span className="line-clamp-4 text-sm font-semibold text-leise">{titel}</span>
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      onError={() => setFehler(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

interface Props {
  item: VodItem;
  nr: number;
  onClick: () => void;
  /** Fortschritt 0..1 für die Leiste am unteren Rand (nur „Weiterschauen"). */
  fortschritt?: number;
}

export function VodPoster({ item, nr, onClick, fortschritt }: Props) {
  return (
    <button
      type="button"
      data-start={nr === 1 || undefined}
      data-sender={item.id}
      onClick={onClick}
      className="balken karte rein group flex min-w-0 flex-col text-left"
      style={{ animationDelay: `${Math.min(nr, 14) * 30}ms` }}
    >
      <span className="relative block aspect-[2/3] w-full overflow-hidden rounded-2xl bg-grund shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] group-hover:ring-2 group-focus-visible:ring-2 ring-akzent">
        <Poster url={item.posterUrl} titel={item.titel} />
        {item.typ === 'serie' && (
          <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide">Serie</span>
        )}
        {fortschritt !== undefined && fortschritt > 0 && (
          <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/50">
            <span className="block h-full bg-akzent" style={{ width: `${Math.min(100, Math.round(fortschritt * 100))}%` }} />
          </span>
        )}
      </span>
      <span className="mt-1.5 block truncate text-sm font-semibold leading-tight">{item.titel}</span>
      <span className="block truncate text-xs text-leise">{[item.jahr, item.genre[0]].filter(Boolean).join(' · ') || item.quelleName}</span>
    </button>
  );
}
