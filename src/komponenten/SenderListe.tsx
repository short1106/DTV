import { spieleAb } from '../lib/navigation';
import { useApp } from '../store';
import type { Channel } from '../types';
import { FavoritKnopf, Hervorgehoben, SenderBadges, useProgramm } from './SenderTeile';
import { SenderLogo } from './SenderLogo';
import { VirtuelleListe } from './VirtuelleListe';

function SenderZeile({ sender, suche, start }: { sender: Channel; suche: string; start: boolean }) {
  const { jetzt } = useProgramm(sender);
  return (
    <div className="flex h-full items-stretch gap-1 pb-1" data-sender={sender.id}>
      <button
        type="button"
        data-start={start || undefined}
        onClick={() => spieleAb(sender.id)}
        className={`balken flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 text-left hover:bg-flaeche ${sender.status === 'tot' ? 'opacity-60 focus:opacity-100' : ''}`}
      >
        <SenderLogo sender={sender} className="h-[2.75rem] w-[4.4rem] rounded-xl" />
        {sender.nummer && (
          <span className="balken-leise w-10 shrink-0 text-right text-lg tabular-nums text-leise max-md:hidden">{sender.nummer}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[1.05rem] font-semibold">
            <Hervorgehoben text={sender.name} suche={suche} />
          </span>
          <span className="balken-leise block truncate text-sm text-leise">
            {jetzt ? jetzt.titel : <Hervorgehoben text={sender.group.split(';').join(', ')} suche={suche} />}
          </span>
        </span>
        <SenderBadges sender={sender} />
      </button>
      <FavoritKnopf sender={sender} className="balken w-12 shrink-0 rounded-2xl text-leise hover:bg-flaeche" />
    </div>
  );
}

interface Props {
  sender: readonly Channel[];
  suche: string;
  label: string;
  stand: string;
}

export function SenderListe({ sender, suche, label, stand }: Props) {
  const tv = useApp((z) => z.tv);
  return (
    <VirtuelleListe
      eintraege={sender}
      hoeheRem={tv ? 4.2 : 3.9}
      schluessel={(s) => s.id}
      zeile={(s, i) => <SenderZeile sender={s} suche={suche} start={i === 0} />}
      label={label}
      stand={stand}
      className="flex-1"
    />
  );
}
