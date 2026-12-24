import { type ReactNode, useEffect, useRef, useState } from 'react';
import { raumlicht, type Senderbild, senderbild, TESTBILD } from '../lib/senderbild';
import type { Channel } from '../types';
import { Zeichen } from './Marke';

export function Bild({ bild, className = 'h-full w-full' }: { bild: Senderbild; className?: string }) {
  return (
    <svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" className={`block ${className}`} aria-hidden="true">
      <rect width="120" height="90" fill={bild.grund} />
      {bild.formen.map(([d, farbe]) => (
        <path key={d} d={d} fill={farbe} />
      ))}
    </svg>
  );
}

/** Taucht den Raum in die Farben des Senders */
export function Raumlicht({ sender }: { sender: Channel }) {
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10" style={{ background: raumlicht(senderbild(sender)) }} />;
}

/** Bildrauschen als kleine, hochskalierte Fläche */
export function Rauschen() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const punkte = ctx.createImageData(96, 72);
    for (let i = 0; i < punkte.data.length; i += 4) {
      punkte.data.fill(Math.random() * 235, i, i + 3);
      punkte.data[i + 3] = 255;
    }
    ctx.putImageData(punkte, 0, 0);
  }, []);
  return <canvas ref={ref} width={96} height={72} aria-hidden="true" className="absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />;
}

/** Senderbild, das beim Umschalten kurz rauscht */
export function Sendung({ sender }: { sender: Channel }) {
  const [gezeigt, setGezeigt] = useState(sender.id);
  const rauscht = gezeigt !== sender.id;
  useEffect(() => {
    if (!rauscht) return;
    const uhr = setTimeout(() => setGezeigt(sender.id), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200);
    return () => clearTimeout(uhr);
  }, [rauscht, sender.id]);
  return (
    <>
      <Bild bild={senderbild(sender)} />
      {rauscht && <Rauschen />}
    </>
  );
}

const STRICHE = 'repeating-linear-gradient(0deg, #17101f 0 1em, transparent 1em 2.5em)';

/** Der Röhrenfernseher. 1em ist ein Hundertstel seiner Breite; die Antenne ragt 9em darüber hinaus, das deckt der Außenabstand. */
export function Roehre({ children, className, drehung = 0, weiter }: { children: ReactNode; className: string; drehung?: number; weiter?: () => void }) {
  const knopf = (
    <>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 h-full w-full">
        <circle cx="50" cy="50" r="45" fill="none" stroke="#17101f" strokeWidth="7" strokeDasharray="2.6 20.96" strokeDashoffset="1.3" />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-[15%] rounded-full bg-[#17101f] transition-transform duration-300"
        style={{ transform: `rotate(${drehung * 30}deg)` }}
      >
        <span className="absolute left-[44%] top-[7%] h-[38%] w-[12%] rounded-full bg-cyan" />
      </span>
    </>
  );
  return (
    <div className={`relative mt-[9.5em] shrink-0 ${className}`}>
      <div className="relative h-[74em] w-[100em]">
        <svg viewBox="0 0 100 88" aria-hidden="true" className="absolute bottom-0 left-0 h-[88em] w-[100em]">
          <path d="M45 17L25 7.5M53 17L75 6.5" stroke="#aaa1ba" strokeWidth="0.9" strokeLinecap="round" />
          <circle cx="25" cy="7.5" r="1.6" fill="#22d3ee" />
          <circle cx="75" cy="6.5" r="1.6" fill="#22d3ee" />
          <path d="M38 17a11 6 0 0 1 22 0z" fill="#4a2f73" />
          <path d="M20 78h8l-4 10h-4zM72 78h8v10h-4z" fill="#aaa1ba" />
        </svg>
        <div className="absolute left-0 top-0 flex h-[66em] w-[100em] gap-[3.5em] rounded-[9em] bg-[#3a2359] p-[4.5em] shadow-[inset_0_0.7em_0_#5b3a8a,inset_0_-1.2em_0_#27163f]">
          <div className="min-w-0 flex-1 rounded-[7em] bg-grund p-[2em]">
            <div className="glas relative h-full w-full overflow-hidden rounded-[6em] bg-[#17101f]">{children}</div>
          </div>
          <div className="flex w-[19em] flex-col items-center justify-between rounded-[5em] bg-platte pb-[4em] pt-[2.5em]">
            {weiter ? (
              <button type="button" onClick={weiter} aria-label="Nächster Sender" className="relative h-[15em] w-[15em] rounded-full">
                {knopf}
              </button>
            ) : (
              <span className="relative h-[15em] w-[15em]">{knopf}</span>
            )}
            <span aria-hidden="true" className="h-[8em] w-[8em] rounded-full bg-[#f2708f]" />
            <span aria-hidden="true" className="h-[18em] w-[12em]" style={{ background: STRICHE }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function Testbildroehre({ className }: { className: string }) {
  return (
    <Roehre className={className}>
      <Bild bild={TESTBILD} />
      <Zeichen className="absolute left-1/2 top-1/2 h-[18em] w-[17em] -translate-x-[44%] -translate-y-1/2" />
    </Roehre>
  );
}
