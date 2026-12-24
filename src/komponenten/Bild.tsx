import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UNKLARE_PLATTE } from '../lib/logofarbe';
import { useLogo } from '../lib/logos';
import { useRoute } from '../lib/navigation';
import { lichtfarben, type Senderbild, senderbild, TESTBILD } from '../lib/senderbild';
import { streamTyp } from '../lib/url';
import { starteWiedergabe } from '../lib/wiedergabe';
import { lies, proxyBasis, useApp } from '../store';
import type { Channel } from '../types';
import { Monitor } from './Marke';
import { SenderLogo } from './SenderLogo';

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

/** Taucht den Raum in die Farben des Senders. Verläufe statt blur(), das ruckelt auf dem Fire TV. */
export function Raumlicht({ sender, dahinter = false }: { sender: Channel; dahinter?: boolean }) {
  const { stand } = useLogo(sender);
  const [a, b, c] = lichtfarben(stand?.farbe?.farbe ?? senderbild(sender).formen[0]?.[1] ?? '#7a1fbf');
  const licht = (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-grund">
      <div key={a} className="aufblenden absolute inset-0">
        <div className="wandern absolute -left-[20%] -top-[40%] h-[120%] w-[80%]" style={{ background: `radial-gradient(closest-side, ${a}, transparent)` }} />
        <div className="wandern-gegen absolute -right-[15%] -top-[20%] h-[130%] w-[75%]" style={{ background: `radial-gradient(closest-side, ${b}, transparent)` }} />
        <div className="wandern absolute -bottom-[60%] left-[15%] h-[110%] w-[90%]" style={{ background: `radial-gradient(closest-side, ${c}, transparent)` }} />
      </div>
    </div>
  );
  return dahinter ? createPortal(licht, document.body) : licht;
}

/** Bildrauschen als kleine, hochskalierte Fläche, die springt statt neu gerechnet zu werden */
export function Rauschen({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const punkte = ctx.createImageData(160, 120);
    for (let i = 0; i < punkte.data.length; i += 4) {
      punkte.data.fill(Math.random() * 235, i, i + 3);
      punkte.data[i + 3] = 255;
    }
    ctx.putImageData(punkte, 0, 0);
  }, []);
  return (
    <span aria-hidden="true" className={`absolute inset-0 overflow-hidden ${className}`}>
      <canvas ref={ref} width={160} height={120} className="rauschen absolute -left-1/2 -top-1/2 h-[200%] w-[200%]" style={{ imageRendering: 'pixelated' }} />
    </span>
  );
}

/** Senderkennung: Logo groß auf seiner eigenen Farbe, dahinter ziehen die Formen des Senderbilds vorbei. */
export function Kennung({ sender }: { sender: Channel }) {
  const { stand } = useLogo(sender);
  const bild = senderbild(sender);
  const farbe = stand?.farbe?.farbe ?? bild.formen[0]?.[1] ?? '#7a1fbf';
  const grund = stand ? (stand.farbe?.platte ?? UNKLARE_PLATTE) : bild.grund;
  return (
    <span key={sender.id} aria-hidden="true" className="absolute inset-0 block overflow-hidden" style={{ background: grund }}>
      <svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" className="schweben absolute inset-0 h-full w-full">
        {bild.formen.map(([d, f]) => (
          <path key={d} d={d} fill={stand ? farbe : f} opacity={stand ? 0.1 : 1} />
        ))}
      </svg>
      {stand ? (
        <SenderLogo sender={sender} className="aufploppen !absolute inset-[16%] !bg-transparent !shadow-none" rand="0" />
      ) : (
        <span className="aufploppen absolute inset-x-0 bottom-[7%] truncate bg-grund/85 px-[5%] py-[2%] text-center font-titel text-[7em] font-extrabold leading-tight text-text">{sender.name}</span>
      )}
      <span className="glanz absolute inset-y-0 left-0 w-1/3" />
    </span>
  );
}

const VORSCHAU_NACH = 900;
const VORSCHAU_BIS = 180_000;

/** Stummes Livebild des gewählten Senders. Startet erst, wenn man kurz bei ihm bleibt, und endet nach drei Minuten. */
function Vorschau({ sender }: { sender: Channel }) {
  const video = useRef<HTMLVideoElement>(null);
  const [laeuft, setLaeuft] = useState(false);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let stoppe: (() => void) | null = null;
    const ende = (): void => {
      clearTimeout(beginn);
      clearTimeout(schluss);
      stoppe?.();
      stoppe = null;
      setLaeuft(false);
    };
    const { proxyAktiv } = lies().einstellungen;
    const beginn = setTimeout(() => {
      stoppe = starteWiedergabe(v, sender.url, { proxyBasis: proxyBasis() || null, proxyErzwingen: proxyAktiv, qualitaet: '480', beiFehler: ende });
    }, VORSCHAU_NACH);
    const schluss = setTimeout(ende, VORSCHAU_BIS);
    const verdeckt = (): void => {
      if (document.hidden) ende();
    };
    document.addEventListener('visibilitychange', verdeckt);
    return () => {
      document.removeEventListener('visibilitychange', verdeckt);
      ende();
    };
  }, [sender.url]);
  return (
    <video
      ref={video}
      muted
      playsInline
      tabIndex={-1}
      aria-hidden="true"
      onCanPlay={(e) => void e.currentTarget.play().catch(() => undefined)}
      onPlaying={() => setLaeuft(true)}
      className={`absolute inset-0 h-full w-full bg-black object-cover transition-opacity duration-500 ${laeuft ? '' : 'opacity-0'}`}
    />
  );
}

function useVorschauErlaubt(sender: Channel): boolean {
  const an = useApp((z) => z.einstellungen.liveVorschau);
  // Xtream-Zugänge erlauben oft nur eine Verbindung, die braucht der Player.
  const xtream = useApp((z) => z.quellen.some((q) => q.id === sender.quelleId && q.xtream));
  const imPlayer = useRoute().ansicht === 'player';
  const netz = (navigator as { connection?: { saveData?: boolean; type?: string } }).connection;
  return an && !xtream && !imPlayer && !netz?.saveData && netz?.type !== 'cellular' && sender.status !== 'tot' && streamTyp(sender.url) !== 'embed';
}

/** Was auf dem Bildschirm des großen Fernsehers läuft; rauscht beim Umschalten kurz. */
export function Sendung({ sender }: { sender: Channel }) {
  const [gezeigt, setGezeigt] = useState(sender.id);
  const rauscht = gezeigt !== sender.id;
  const vorschau = useVorschauErlaubt(sender);
  useEffect(() => {
    if (!rauscht) return;
    const uhr = setTimeout(() => setGezeigt(sender.id), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240);
    return () => clearTimeout(uhr);
  }, [rauscht, sender.id]);
  return (
    <>
      <Kennung sender={sender} />
      {vorschau && <Vorschau key={sender.id} sender={sender} />}
      {rauscht && <Rauschen />}
      <span aria-hidden="true" className="bildlauf-band absolute inset-x-0 top-0 h-1/4" />
    </>
  );
}

const PEGEL = [-0.2, -0.9, -0.5, -1.3, -0.1, -0.7, -1.1, -0.4];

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
        <span className="absolute left-[44%] top-[7%] h-[38%] w-[12%] rounded-full bg-akzent" />
      </span>
    </>
  );
  return (
    <div className={`relative mt-[9.5em] shrink-0 ${className}`}>
      <div aria-hidden="true" className="schein absolute -bottom-[6em] left-[4em] h-[16em] w-[92em]" />
      <div className="relative h-[74em] w-[100em]">
        <svg viewBox="0 0 100 88" aria-hidden="true" className="absolute bottom-0 left-0 h-[88em] w-[100em]">
          {/* Der Schlüssel startet das Wackeln bei jedem Umschalten neu. */}
          <g key={drehung} className="wackeln">
            <path d="M45 17L25 7.5M53 17L75 6.5" stroke="#aaa1ba" strokeWidth="0.9" strokeLinecap="round" />
            <circle cx="25" cy="7.5" r="1.6" fill="#cb82ff" />
            <circle cx="75" cy="6.5" r="1.6" fill="#cb82ff" />
          </g>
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
            <span aria-hidden="true" className="puls h-[8em] w-[8em] rounded-full bg-[#dc3bff]" />
            <span aria-hidden="true" className="flex h-[18em] w-[12em] flex-col justify-between">
              {PEGEL.map((verzug, i) => (
                <span key={i} className="pegel h-[1em] rounded-full bg-[#17101f]" style={{ animationDelay: `${verzug}s` }} />
              ))}
            </span>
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
      <Monitor lebendig className="absolute left-1/2 top-1/2 h-[21em] w-[22em] -translate-x-1/2 -translate-y-1/2" />
      <span aria-hidden="true" className="bildlauf-band absolute inset-x-0 top-0 h-1/4" />
    </Roehre>
  );
}
