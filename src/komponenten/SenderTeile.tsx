import { useEffect, useState } from 'react';
import { jetztUndDanach } from '../lib/epg';
import { markiereTreffer } from '../lib/text';
import { schalteFavorit, useApp } from '../store';
import type { Badge, Channel } from '../types';
import { Symbol } from './Symbol';

export function SenderLogo({ sender, className }: { sender: Channel; className: string }) {
  const [kaputt, setKaputt] = useState<string | null>(null);
  const zeigen = sender.logo && kaputt !== sender.logo;
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-platte ${className}`} aria-hidden="true">
      {zeigen ? (
        <img
          src={sender.logo ?? undefined}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain p-[8%]"
          onError={() => setKaputt(sender.logo)}
        />
      ) : (
        <span className="line-clamp-2 px-1 text-center text-[0.7rem] font-bold leading-tight text-grund">{sender.name}</span>
      )}
    </span>
  );
}

const BADGES: Record<Badge, { zeichen: string; text: string }> = {
  abo: { zeichen: 'Ⓢ', text: 'Abo' },
  geo: { zeichen: 'Ⓖ', text: 'Geoblockt' },
  youtube: { zeichen: 'Ⓨ', text: 'YouTube' },
  twitch: { zeichen: 'Ⓣ', text: 'Twitch' },
};

export function SenderBadges({ sender }: { sender: Channel }) {
  if (!sender.badges.length && sender.status !== 'tot' && sender.status !== 'geoblockt') return null;
  return (
    <span className="flex shrink-0 gap-1.5 text-xs font-semibold">
      {sender.badges.map((b) => (
        <span key={b} className="rounded bg-grund px-1.5 py-0.5 text-text">
          <span aria-hidden="true">{BADGES[b].zeichen} </span>
          {BADGES[b].text}
        </span>
      ))}
      {sender.status === 'tot' && <span className="rounded bg-grund px-1.5 py-0.5 text-fehler">Offline</span>}
      {sender.status === 'geoblockt' && !sender.badges.includes('geo') && (
        <span className="rounded bg-grund px-1.5 py-0.5 text-warnung">Gesperrt</span>
      )}
    </span>
  );
}

export function Hervorgehoben({ text, suche }: { text: string; suche: string }) {
  if (!suche.trim()) return <>{text}</>;
  return (
    <>
      {markiereTreffer(text, suche).map((s, i) =>
        s.treffer ? (
          <mark key={i} className="rounded-sm bg-cyan text-grund">
            {s.text}
          </mark>
        ) : (
          s.text
        ),
      )}
    </>
  );
}

/** Uhrzeit, die sich jede halbe Minute erneuert */
export function useJetzt(): number {
  const [zeit, setZeit] = useState(() => Date.now());
  useEffect(() => {
    const uhr = setInterval(() => setZeit(Date.now()), 30_000);
    return () => clearInterval(uhr);
  }, []);
  return zeit;
}

export function useProgramm(sender: Channel | null): ReturnType<typeof jetztUndDanach> {
  const epg = useApp((z) => z.epg);
  return jetztUndDanach(epg, sender?.tvgId ?? null, useJetzt());
}

export function FavoritKnopf({ sender, className = '' }: { sender: Channel; className?: string }) {
  const aktiv = useApp((z) => z.favoritIds.has(sender.id));
  return (
    <button
      type="button"
      aria-pressed={aktiv}
      aria-label={aktiv ? `${sender.name} aus Favoriten entfernen` : `${sender.name} zu Favoriten hinzufügen`}
      onClick={() => schalteFavorit(sender)}
      className={`flex items-center justify-center ${aktiv ? 'text-cyan' : ''} ${className}`}
    >
      <Symbol name="stern" gefuellt={aktiv} className="h-[1.6rem] w-[1.6rem]" />
    </button>
  );
}
