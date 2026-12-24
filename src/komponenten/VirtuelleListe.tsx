import { useVirtualizer } from '@tanstack/react-virtual';
import { type ReactNode, useEffect, useRef, useState } from 'react';

interface Props<T> {
  eintraege: readonly T[];
  /** Zeilenhöhe in rem, damit der TV-Modus mitwächst */
  hoeheRem: number;
  schluessel: (eintrag: T) => string;
  zeile: (eintrag: T, index: number) => ReactNode;
  label: string;
  /** Wechselt der Wert, springt die Liste nach oben. */
  stand: string;
  className?: string;
}

const remPx = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize);

export function VirtuelleListe<T>({ eintraege, hoeheRem, schluessel, zeile, label, stand, className = '' }: Props<T>) {
  const rahmen = useRef<HTMLDivElement>(null);
  const [rem, setRem] = useState(remPx);
  const liste = useVirtualizer({
    count: eintraege.length,
    getScrollElement: () => rahmen.current,
    estimateSize: () => hoeheRem * rem,
    overscan: 6,
    getItemKey: (i) => {
      const e = eintraege[i];
      return e === undefined ? i : schluessel(e);
    },
  });

  useEffect(() => {
    const messen = (): void => setRem(remPx());
    addEventListener('resize', messen);
    const klasse = new MutationObserver(messen);
    klasse.observe(document.documentElement, { attributeFilter: ['class'] });
    return () => {
      removeEventListener('resize', messen);
      klasse.disconnect();
    };
  }, []);

  useEffect(() => liste.measure(), [liste, rem, hoeheRem]);
  useEffect(() => {
    if (rahmen.current) rahmen.current.scrollTop = 0;
  }, [stand]);

  return (
    <div ref={rahmen} data-gruppe className={`min-h-0 overflow-y-auto overscroll-contain ${className}`}>
      <ul aria-label={label} className="relative w-full" style={{ height: liste.getTotalSize() }}>
        {liste.getVirtualItems().map((v) => {
          const eintrag = eintraege[v.index];
          if (eintrag === undefined) return null;
          return (
            <li
              key={v.key}
              aria-setsize={eintraege.length}
              aria-posinset={v.index + 1}
              className="absolute left-0 top-0 w-full"
              style={{ height: v.size, transform: `translateY(${v.start}px)` }}
            >
              {zeile(eintrag, v.index)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
