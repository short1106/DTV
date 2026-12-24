import { useEffect, useId, useState } from 'react';

/** Das D von Dulidan Studios, aus logo-mark.webp nachgezeichnet: Pfad, Farbe innen, Farbe außen */
const FACETTEN = [
  ['M16 38H121V166L16 227Z', '#6a1aae', '#8a27d2'],
  ['M16 266L147 189V340L16 415Z', '#7a18b3', '#9a25d6'],
  ['M155 37H285C378 37 452 92 483 180L375 246C375 190 333 146 275 146H155Z', '#b51cec', '#dc3bff'],
  ['M483 180C508 246 502 345 430 410L304 343C348 334 375 302 375 246Z', '#7a18bf', '#a02bdc'],
  ['M430 410C392 451 342 473 285 473H16V459L200 348H290Q298 348 304 343Z', '#4f1689', '#8d22cc'],
] as const;

/** Unser Zeichen: ein Röhrenmonitor, auf dessen Schirm das Dulidan-D leuchtet. */
export function Monitor({ className, lebendig = false }: { className: string; lebendig?: boolean }) {
  const id = useId();
  return (
    <svg viewBox="0 0 120 112" className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        {FACETTEN.map(([d, innen, aussen], i) => (
          <linearGradient key={d} id={`${id}${i}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor={innen} />
            <stop offset="1" stopColor={aussen} />
          </linearGradient>
        ))}
        <radialGradient id={`${id}s`} cx=".5" cy=".45" r=".75">
          <stop offset="0" stopColor="#2a1244" />
          <stop offset="1" stopColor="#0b0512" />
        </radialGradient>
        <clipPath id={`${id}c`}>
          <path d="M22 16Q60 10 98 16Q104 46 98 76Q60 82 22 76Q16 46 22 16Z" />
        </clipPath>
      </defs>
      <path d="M42 94H78L84 108H36Z" fill="#8d7ba8" />
      <path d="M28 105H92Q95 105 95 108T92 111H28Q25 111 25 108T28 105Z" fill="#cfc3df" />
      <rect x="4" y="2" width="112" height="95" rx="16" fill="#e9e4f2" />
      <path d="M4 80V81Q4 97 20 97H100Q116 97 116 81V80Q116 92 100 92H20Q4 92 4 80Z" fill="#b5a7c9" />
      <rect x="11" y="7" width="98" height="78" rx="13" fill="#2a1a3d" />
      <g clipPath={`url(#${id}c)`}>
        <rect x="14" y="8" width="92" height="76" fill={`url(#${id}s)`} />
        <g transform="translate(24 10.4) scale(.14)">
          {FACETTEN.map(([d], i) => (
            <path key={d} d={d} fill={`url(#${id}${i})`} className={lebendig ? 'facette' : undefined} style={lebendig ? { animationDelay: `${0.35 + i * 0.09}s` } : undefined} />
          ))}
        </g>
        {lebendig && <rect x="14" y="8" width="92" height="14" fill="#fff" opacity=".12" className="bildlauf" />}
        <path d="M22 16Q60 10 98 16L96 26Q60 20 24 30Z" fill="#fff" opacity=".09" />
      </g>
      <circle cx="100" cy="91" r="2.2" fill="#dc3bff" />
      <path d="M18 91H34" stroke="#b5a7c9" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** Monitor mit Schriftzug, Größe über die Schriftgröße von `className` */
export function Wortmarke({ className = '', lebendig = false }: { className?: string; lebendig?: boolean }) {
  return (
    <span role="img" aria-label="Dulidan TV" className={`flex shrink-0 items-center gap-[0.55em] whitespace-nowrap font-marke leading-none ${className}`}>
      <Monitor className="h-[2.1em] w-[2.25em]" lebendig={lebendig} />
      <span aria-hidden="true" className="flex flex-col gap-[0.25em]">
        <span className="font-extrabold leading-none tracking-[0.04em]">DULIDAN</span>
        <span className="text-[0.62em] font-semibold leading-none tracking-[0.42em] text-akzent">TV</span>
      </span>
    </span>
  );
}

/** Läuft einmal beim Öffnen über der schon ladenden App und hält nichts auf. */
export function Vorspann() {
  const [an, setAn] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const uhr = setTimeout(() => setAn(false), 1700);
    return () => clearTimeout(uhr);
  }, []);
  if (!an) return null;
  return (
    <div aria-hidden="true" className="vorspann pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center gap-6 bg-grund">
      <Monitor lebendig className="einschalten h-[38vmin] w-[41vmin]" />
      <span className="rein font-marke text-[5vmin] font-extrabold leading-none tracking-[0.04em]" style={{ animationDelay: '0.6s' }}>
        DULIDAN <span className="font-semibold text-akzent">TV</span>
      </span>
    </div>
  );
}
