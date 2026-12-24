import { spieleAb } from '../lib/navigation';
import { fortschritt } from '../lib/programmplan';
import type { Channel, Programm } from '../types';
import { SenderLogo } from './SenderLogo';
import { useJetzt } from './SenderTeile';

/** Drei hüpfende Balken: hier läuft etwas */
export function Pegel({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`flex h-[0.9em] items-end gap-[0.15em] ${className}`}>
      {[-0.1, -0.5, -0.3].map((v) => (
        <span key={v} className="pegel-hoch h-full w-[0.22em] rounded-full bg-current" style={{ animationDelay: `${v}s` }} />
      ))}
    </span>
  );
}

export function Karte({ sender, sendung, nr }: { sender: Channel; sendung?: Programm; nr: number }) {
  const zeit = useJetzt();
  return (
    <button
      type="button"
      data-sender={sender.id}
      onClick={() => spieleAb(sender.id)}
      className="karte rein relative w-[10rem] shrink-0 rounded-2xl text-left md:w-[12rem]"
      style={{ animationDelay: `${Math.min(nr, 8) * 45}ms` }}
    >
      <SenderLogo sender={sender} rand="14% 18%" className="h-[5.8rem] w-full rounded-2xl md:h-[6.8rem]" />
      <span className="block px-1 pt-2">
        <span className="block truncate font-semibold leading-tight">{sendung?.titel ?? sender.name}</span>
        {sendung ? (
          <>
            <span className="block truncate text-sm text-leise">{sender.name}</span>
            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/20">
              <span className="wachsen block h-full rounded-full bg-akzent" style={{ width: `${fortschritt(sendung, zeit)}%` }} />
            </span>
          </>
        ) : (
          <span className="block truncate text-sm text-leise">{sender.group.split(';')[0]}</span>
        )}
      </span>
    </button>
  );
}
