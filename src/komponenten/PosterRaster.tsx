import { useVirtualizer } from '@tanstack/react-virtual';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { VodItem } from '../types';

interface Props {
  items: readonly VodItem[];
  karte: (item: VodItem, nr: number) => ReactNode;
  /** Wechselt der Wert, springt das Raster nach oben. */
  stand: string;
  label: string;
}

const remPx = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize);
/** Mindestbreite einer Spalte in rem (wächst im TV-Modus mit). */
const MIN_SPALTE_REM = 8.5;

/** Virtualisiertes Poster-Raster. Rendert nur die sichtbaren Zeilen. */
export function PosterRaster({ items, karte, stand, label }: Props) {
  const rahmen = useRef<HTMLDivElement>(null);
  const [{ spalten, breite }, setMass] = useState({ spalten: 3, breite: 0 });

  useLayoutEffect(() => {
    const messen = (): void => {
      const el = rahmen.current;
      if (!el) return;
      const w = el.clientWidth;
      const rem = remPx();
      const s = Math.max(2, Math.min(8, Math.floor(w / (MIN_SPALTE_REM * rem))));
      setMass({ spalten: s, breite: w });
    };
    messen();
    const beob = new ResizeObserver(messen);
    if (rahmen.current) beob.observe(rahmen.current);
    const klasse = new MutationObserver(messen);
    klasse.observe(document.documentElement, { attributeFilter: ['class'] });
    return () => {
      beob.disconnect();
      klasse.disconnect();
    };
  }, []);

  const reihen: VodItem[][] = [];
  for (let i = 0; i < items.length; i += spalten) reihen.push(items.slice(i, i + spalten));

  // Poster 2:3 plus Platz für zwei Textzeilen.
  const zellBreite = breite ? breite / spalten : MIN_SPALTE_REM * 16;
  const reihenHoehe = zellBreite * 1.5 + 3.5 * remPx();

  const liste = useVirtualizer({
    count: reihen.length,
    getScrollElement: () => rahmen.current,
    estimateSize: () => reihenHoehe,
    overscan: 3,
    getItemKey: (i) => reihen[i]?.map((x) => x.id).join(',') ?? i,
  });

  useEffect(() => liste.measure(), [liste, reihenHoehe, spalten]);
  useEffect(() => {
    if (rahmen.current) rahmen.current.scrollTop = 0;
  }, [stand]);

  return (
    <div ref={rahmen} data-gruppe className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <ul aria-label={label} className="relative w-full" style={{ height: liste.getTotalSize() }}>
        {liste.getVirtualItems().map((v) => {
          const reihe = reihen[v.index];
          if (!reihe) return null;
          return (
            <li
              key={v.key}
              className="absolute left-0 top-0 grid w-full gap-3 pb-3"
              style={{ gridTemplateColumns: `repeat(${spalten}, minmax(0, 1fr))`, transform: `translateY(${v.start}px)` }}
            >
              {reihe.map((item, i) => karte(item, v.index * spalten + i + 1))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
