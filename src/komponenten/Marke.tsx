const PFADE = [
  ['M145 35.2C264.2 92.2 394 178.4 486 247Q500 257 500 260L492 266H356L348 260C296 220 220 178 145 156Z', '#5fe6f8'],
  ['M127 492.3L145 484.8C264.2 427.8 394 341.6 486 273Q500 263 500 260H348C296 300 215 345 128 368Z', '#22d3ee'],
  ['M0 0H62C78.6 6 95.6 12.9 113 20.5V190L0 262Z', '#0b86a3'],
  ['M0 520H62C78.6 514 95.6 507.1 113 499.5L130 492V216L0 299Z', '#12a8c8'],
] as const;

/** Das Dulidan-Zeichen. Einfarbig dient es zugleich als Abspielzeichen. */
export function Zeichen({ className, einfarbig = false }: { className: string; einfarbig?: boolean }) {
  return (
    <svg viewBox="0 0 500 520" className={`shrink-0 ${className}`} aria-hidden="true">
      {PFADE.map(([d, farbe]) => (
        <path key={d} d={d} fill={einfarbig ? 'currentColor' : farbe} />
      ))}
    </svg>
  );
}

/** Zeichen mit Schriftzug, Größe über die Schriftgröße von `className` */
export function Wortmarke({ className = '' }: { className?: string }) {
  return (
    <span role="img" aria-label="Dulidan TV" className={`flex shrink-0 items-center gap-[0.6em] whitespace-nowrap font-marke leading-none ${className}`}>
      <Zeichen className="h-[1.9em] w-[1.83em]" />
      <span aria-hidden="true" className="flex flex-col gap-[0.25em]">
        <span className="font-extrabold leading-none tracking-[0.04em]">DULIDAN</span>
        <span className="text-[0.62em] font-semibold leading-none tracking-[0.42em] text-leise">TV</span>
      </span>
    </span>
  );
}
