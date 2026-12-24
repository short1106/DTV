import { useMemo, useRef, useState } from 'react';
import { Bild, Raumlicht, Roehre, Sendung, Testbildroehre } from '../komponenten/Bild';
import { Zeichen } from '../komponenten/Marke';
import { FavoritKnopf, SenderBadges, SenderLogo, useProgramm, useJetzt } from '../komponenten/SenderTeile';
import { UpdateHinweis } from '../komponenten/Update';
import { geheZu, spieleAb } from '../lib/navigation';
import { fortschritt } from '../lib/programmplan';
import { senderbild } from '../lib/senderbild';
import { uhrzeit } from '../lib/text';
import { useApp } from '../store';
import type { Channel } from '../types';

const PLAETZE = 12;

/** Zuletzt gesehen, dann Favoriten, dann Verlauf, dann irgendetwas aus der Liste */
function useReihe(): Channel[] {
  const verlauf = useApp((z) => z.verlauf);
  const favoriten = useApp((z) => z.favoriten);
  const alle = useApp((z) => z.sender);
  return useMemo(() => {
    const reihe = new Map<string, Channel>();
    const auffuellen = (liste: readonly Channel[]): void => {
      for (const s of liste) {
        if (reihe.size >= PLAETZE) return;
        if (!reihe.has(s.id)) reihe.set(s.id, s);
      }
    };
    auffuellen(verlauf.slice(0, 1).map((v) => v.sender));
    auffuellen(favoriten.map((f) => f.sender));
    auffuellen(verlauf.map((v) => v.sender));
    if (reihe.size < PLAETZE) auffuellen(alle.slice(0, 200).filter((s) => s.status !== 'tot'));
    return [...reihe.values()];
  }, [verlauf, favoriten, alle]);
}

function Sendezeit({ sender }: { sender: Channel }) {
  const { jetzt, danach } = useProgramm(sender);
  const zeit = useJetzt();
  if (!jetzt) return <p className="truncate text-leise">{sender.group.split(';').join(', ')}</p>;
  return (
    <div>
      <div className="flex items-center gap-3 font-medium tabular-nums">
        <span>{uhrzeit(jetzt.start)}</span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
          <span className="block h-full bg-text" style={{ width: `${fortschritt(jetzt, zeit)}%` }} />
        </span>
        <span>{uhrzeit(jetzt.ende)}</span>
      </div>
      {danach && <p className="mt-1 truncate text-sm text-leise">Danach: {danach.titel}</p>}
    </div>
  );
}

function Buehne({ reihe }: { reihe: Channel[] }) {
  const [wahl, setWahl] = useState<string | null>(null);
  const [drehung, setDrehung] = useState(0);
  const letzter = useApp((z) => z.verlauf[0]?.sender.id);
  // Beim ersten Tippen wird nur umgeschaltet; war der Sender schon gewählt, startet er.
  const warGewaehlt = useRef(false);
  const i = Math.max(0, reihe.findIndex((s) => s.id === wahl));
  const sender = reihe[i];
  const { jetzt } = useProgramm(sender ?? null);
  if (!sender) return null;

  const schalte = (ziel: number): void => {
    const neu = reihe[ziel];
    if (!neu || ziel === i) return;
    setWahl(neu.id);
    setDrehung(drehung + (ziel === 0 && i === reihe.length - 1 ? 1 : ziel - i));
  };

  return (
    <>
      <Raumlicht sender={sender} />
      <div className="flex min-h-0 shrink-0 flex-col-reverse items-center gap-5 md:flex-row md:justify-between md:gap-10">
        <section aria-live="polite" aria-label="Gewählter Sender" data-sender={sender.id} className="flex w-full min-w-0 flex-col gap-3 md:max-w-[42vw] md:flex-1 md:gap-4">
          <p className="flex items-center gap-3 text-lg font-semibold md:text-xl">
            <span className="font-titel text-2xl font-extrabold text-cyan md:text-3xl">{String(i + 1).padStart(2, '0')}</span>
            <span className="truncate">{jetzt ? sender.name : sender.id === letzter ? 'Weiterschauen' : 'Live'}</span>
            <SenderBadges sender={sender} />
          </p>
          <h1 className="line-clamp-3 break-words text-[2rem] font-extrabold leading-[0.98] md:text-[min(4.6vw,8vh)]" lang="de">
            {jetzt?.titel ?? sender.name}
          </h1>
          <Sendezeit sender={sender} />
          <div className="flex items-center gap-3">
            <button type="button" data-start className="knopf knopf-haupt !min-h-[3rem] !px-6" onClick={() => spieleAb(sender.id)}>
              <Zeichen einfarbig className="h-5 w-5" />
              {sender.id === letzter ? 'Weiterschauen' : 'Einschalten'}
            </button>
            <FavoritKnopf sender={sender} className="h-12 w-12 rounded-full bg-white/15" />
          </div>
        </section>
        <Roehre
          drehung={drehung}
          {...(reihe.length > 1 ? { weiter: () => schalte((i + 1) % reihe.length) } : {})}
          className="text-[min(0.8vw,0.42vh)] md:text-[min(0.41vw,0.66vh)]"
        >
          <Sendung sender={sender} />
          {sender.logo && <SenderLogo sender={sender} className="absolute right-[7%] top-[8%] h-[11em] w-[17em] !rounded-[2em]" />}
        </Roehre>
      </div>
      {reihe.length > 1 && (
        <div role="group" aria-label="Umschalten" data-gruppe className="-mx-1 grid shrink-0 grid-cols-4 gap-x-2.5 gap-y-3 p-1 md:grid-cols-12">
          {reihe.map((s, n) => (
            <button
              key={s.id}
              type="button"
              data-sender={s.id}
              aria-pressed={n === i}
              onFocus={() => schalte(n)}
              onPointerDown={() => (warGewaehlt.current = n === i)}
              onClick={(e) => {
                if (e.detail === 0 || warGewaehlt.current) spieleAb(s.id);
                else schalte(n);
              }}
              className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl text-sm font-semibold md:text-xs xl:text-sm"
            >
              <span className={`block h-[3.75rem] w-full overflow-hidden rounded-xl md:h-[min(5vw,3.9rem)] ${n === i ? 'ring-4 ring-cyan' : ''}`}>
                <Bild bild={senderbild(s)} />
              </span>
              <span className={`w-full truncate text-center ${n === i ? 'text-cyan' : ''}`}>{s.name}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Kachel({ sender }: { sender: Channel }) {
  return (
    <button
      type="button"
      data-sender={sender.id}
      onClick={() => spieleAb(sender.id)}
      className="balken w-[9.5rem] shrink-0 rounded-2xl p-2 text-left hover:bg-white/10"
    >
      <span className="block h-[5.8rem] overflow-hidden rounded-xl">
        <Bild bild={senderbild(sender)} />
      </span>
      <span className="mt-2 block truncate font-semibold">{sender.name}</span>
      <span className="balken-leise block truncate text-sm text-leise">{sender.group.split(';')[0]}</span>
    </button>
  );
}

export function Start() {
  const reihe = useReihe();
  const verlauf = useApp((z) => z.verlauf);
  const favoriten = useApp((z) => z.favoriten);

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto overscroll-contain -mx-1.5 px-1.5 pb-4">
      <UpdateHinweis />
      {reihe.length ? (
        <Buehne reihe={reihe} />
      ) : (
        <div className="flex flex-1 flex-col-reverse items-center justify-center gap-6 md:flex-row md:justify-between">
          <div className="max-w-xl">
            <h1 className="text-4xl font-extrabold leading-none md:text-[min(4.6vw,8vh)]">Noch kein Programm</h1>
            <p className="mt-4 text-leise">Aktiviere eine Quelle oder füge deine eigene Playlist hinzu.</p>
            <button type="button" data-start className="knopf knopf-haupt mt-6" onClick={() => geheZu('quellen')}>
              Quelle hinzufügen
            </button>
          </div>
          <Testbildroehre className="text-[min(0.8vw,0.42vh)] md:text-[min(0.41vw,0.66vh)]" />
        </div>
      )}

      {verlauf.length > 1 && (
        <section aria-labelledby="zuletzt" className="shrink-0 md:pt-4">
          <h2 id="zuletzt" className="mb-2 text-2xl font-extrabold">
            Zuletzt gesehen
          </h2>
          <div data-gruppe className="-mx-1 flex gap-1 overflow-x-auto p-1">
            {verlauf.slice(0, 20).map((v) => (
              <Kachel key={v.sender.id} sender={v.sender} />
            ))}
          </div>
        </section>
      )}
      {reihe.length > 0 && !favoriten.length && <p className="shrink-0 text-leise">Tippe bei einem Sender auf den Stern, dann steht er hier vorn.</p>}
    </div>
  );
}
