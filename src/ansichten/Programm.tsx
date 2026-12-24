import { useMemo, useState, useSyncExternalStore } from 'react';
import { SenderLogo } from '../komponenten/SenderLogo';
import { useJetzt } from '../komponenten/SenderTeile';
import { VirtuelleListe } from '../komponenten/VirtuelleListe';
import { epgSchluessel } from '../lib/epg';
import { geheZu, spieleAb } from '../lib/navigation';
import { bloecke, fensterStart, zeitmarken } from '../lib/programmplan';
import { useLogo } from '../lib/logos';
import { blockfarbe, senderbild } from '../lib/senderbild';
import { uhrzeit } from '../lib/text';
import { melde, useApp } from '../store';
import type { Channel, Programm as Sendung } from '../types';

const BREIT = matchMedia('(min-width: 768px)');
const useBreit = (): boolean =>
  useSyncExternalStore(
    (fn) => {
      BREIT.addEventListener('change', fn);
      return () => BREIT.removeEventListener('change', fn);
    },
    () => BREIT.matches,
  );

interface Wahl {
  sender: Channel;
  sendung: Sendung;
}

function Zeile({ sender, liste, von, bis, zeit, waehle }: { sender: Channel; liste: readonly Sendung[]; von: number; bis: number; zeit: number; waehle: (w: Wahl) => void }) {
  const { stand } = useLogo(sender);
  const farbe = blockfarbe(stand?.farbe?.farbe ?? senderbild(sender).grund);
  return (
    <div className="flex h-full gap-2 pb-1.5" data-sender={sender.id}>
      <span className="relative w-[4.6rem] shrink-0 overflow-hidden rounded-xl md:w-[8.5rem]">
        <SenderLogo sender={sender} rand="0.25rem 0.6rem" className="h-[calc(100%-1rem)] w-full" />
        <span className="absolute inset-x-0 bottom-0 truncate bg-erhoben px-2 text-xs font-bold leading-4">{sender.name}</span>
      </span>
      <span className="relative min-w-0 flex-1">
        {bloecke(liste, von, bis, zeit).map(({ programm, links, breite, laeuft }) => (
          <button
            key={programm.start}
            type="button"
            title={programm.titel}
            onFocus={() => waehle({ sender, sendung: programm })}
            onMouseEnter={() => waehle({ sender, sendung: programm })}
            onClick={() => {
              if (laeuft) spieleAb(sender.id);
              else melde(`„${programm.titel}“ beginnt um ${uhrzeit(programm.start)} Uhr auf ${sender.name}.`);
            }}
            className="balken wachsen absolute inset-y-0 overflow-hidden rounded-xl border-r-4 border-grund bg-flaeche px-3 text-left font-bold"
            style={{ left: `${links}%`, width: `${breite}%`, animationDelay: `${links * 2}ms`, ...(laeuft ? { background: farbe.grund, color: farbe.schrift } : {}) }}
            data-laeuft={laeuft || undefined}
          >
            <span className="block truncate">{programm.titel}</span>
            {laeuft && <span aria-hidden="true" className="absolute bottom-0 left-0 h-1.5 bg-current" style={{ width: `${((((zeit - von) / (bis - von)) * 100 - links) / breite) * 100}%` }} />}
          </button>
        ))}
      </span>
    </div>
  );
}

export function Programm() {
  const epg = useApp((z) => z.epg);
  const status = useApp((z) => z.epgStatus);
  const alle = useApp((z) => z.sender);
  const favoriten = useApp((z) => z.favoriten);
  const zeit = useJetzt();
  const breit = useBreit();
  const [wahl, setWahl] = useState<Wahl | null>(null);

  // Favoriten zuerst, danach alle übrigen Sender mit Programmdaten
  const zeilen = useMemo(() => {
    const reihe = new Map<string, { sender: Channel; liste: readonly Sendung[] }>();
    for (const sender of [...favoriten.map((f) => f.sender), ...alle]) {
      const liste = sender.tvgId ? epg.get(epgSchluessel(sender.tvgId)) : undefined;
      if (liste?.length && !reihe.has(sender.id)) reihe.set(sender.id, { sender, liste });
    }
    return [...reihe.values()];
  }, [alle, epg, favoriten]);

  const spalten = breit ? 4 : 2;
  const von = fensterStart(zeit);
  const bis = von + spalten * 1_800_000;

  if (!zeilen.length) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-4">
        <h1 className="text-5xl font-extrabold leading-none">{status.laedt ? 'Programm wird geladen …' : 'Noch kein Programm'}</h1>
        <p className="max-w-prose text-leise">
          {status.fehler ??
            (status.geladen
              ? 'In deiner Programmdatei steht nichts zu deinen Sendern. Vielleicht passt eine andere besser.'
              : 'Trag in den Einstellungen die Adresse einer XMLTV-Datei ein. Dann siehst du hier, was läuft und was danach kommt.')}
        </p>
        <button type="button" data-start className="knopf knopf-haupt" onClick={() => geheZu('einstellungen')}>
          Zu den Einstellungen
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-2 flex min-h-[3.4rem] flex-wrap items-end justify-between gap-x-6">
        <h1 key={wahl?.sendung.titel} className="rein min-w-0 max-w-full truncate text-3xl font-extrabold leading-tight md:text-5xl">{wahl?.sendung.titel ?? 'Programm'}</h1>
        <p className="min-h-[1.5rem] text-leise">
          {wahl
            ? `${wahl.sender.name}, ${uhrzeit(wahl.sendung.start)} bis ${uhrzeit(wahl.sendung.ende)}`
            : `${zeilen.length.toLocaleString('de')} Sender mit Programm`}
        </p>
      </div>
      <div aria-hidden="true" className="relative mb-2 ml-[5.1rem] flex text-sm font-semibold tabular-nums text-leise md:ml-[9rem]">
        {zeitmarken(von, spalten).map((z) => (
          <span key={z} className="flex-1">
            {uhrzeit(z)}
          </span>
        ))}
        <span className="absolute -bottom-2 h-2 w-1 rounded-full bg-akzent" style={{ left: `${((zeit - von) / (bis - von)) * 100}%` }} />
      </div>
      <VirtuelleListe
        eintraege={zeilen}
        hoeheRem={3.6}
        schluessel={(z) => z.sender.id}
        zeile={({ sender, liste }) => <Zeile sender={sender} liste={liste} von={von} bis={bis} zeit={zeit} waehle={setWahl} />}
        label="Programm"
        stand=""
        className="flex-1"
      />
    </div>
  );
}
