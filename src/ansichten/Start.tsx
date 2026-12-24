import { SenderBadges, SenderLogo, useProgramm } from '../komponenten/SenderTeile';
import { Seite } from '../komponenten/Seite';
import { UpdateHinweis } from '../komponenten/Update';
import { Symbol } from '../komponenten/Symbol';
import { useKonto } from '../konto/konto';
import { geheZu, spieleAb } from '../lib/navigation';
import { useApp } from '../store';
import type { Channel } from '../types';

function Kachel({ sender }: { sender: Channel }) {
  return (
    <button
      type="button"
      data-sender={sender.id}
      onClick={() => spieleAb(sender.id)}
      className="balken w-[9.5rem] shrink-0 rounded-xl p-2 text-left hover:bg-flaeche"
    >
      <SenderLogo sender={sender} className="h-[5.2rem] w-full" />
      <span className="mt-2 block truncate font-semibold">{sender.name}</span>
      <span className="balken-leise block truncate text-sm text-leise">{sender.group.split(';')[0]}</span>
    </button>
  );
}

function Weiterschauen({ sender }: { sender: Channel }) {
  const { jetzt, danach } = useProgramm(sender);
  return (
    <button
      type="button"
      data-start
      data-sender={sender.id}
      onClick={() => spieleAb(sender.id)}
      className="balken mb-8 flex w-full items-center gap-5 rounded-2xl bg-flaeche p-4 text-left hover:bg-erhoben md:gap-7 md:p-6"
    >
      <SenderLogo sender={sender} className="h-[5rem] w-[8rem] md:h-[7.500rem] md:w-[12rem]" />
      <span className="min-w-0 flex-1">
        <span className="balken-leise block text-leise">Weiterschauen</span>
        <span className="mt-1 line-clamp-2 text-2xl font-extrabold tracking-tight md:text-4xl">{sender.name}</span>
        {jetzt && <span className="mt-1 block truncate">Jetzt: {jetzt.titel}</span>}
        {danach && <span className="balken-leise block truncate text-sm text-leise">Danach: {danach.titel}</span>}
        <span className="mt-2 block">
          <SenderBadges sender={sender} />
        </span>
      </span>
      <Symbol name="play" gefuellt className="h-9 w-9 max-md:hidden" />
    </button>
  );
}

export function Start() {
  const verlauf = useApp((z) => z.verlauf);
  const favoriten = useApp((z) => z.favoriten);
  const anzahl = useApp((z) => z.sender.length);
  const { nutzer } = useKonto();
  const letzter = verlauf[0]?.sender;

  return (
    <Seite
      titel="Dulidan TV"
      rechts={
        <button type="button" className="knopf" onClick={() => geheZu('konto')}>
          <Symbol name="konto" />
          <span className="max-w-[10rem] truncate">{nutzer ? nutzer.name || 'Konto' : 'Anmelden'}</span>
        </button>
      }
    >
      <UpdateHinweis />
      {letzter && <Weiterschauen sender={letzter} />}

      {!letzter && (
        <div className="mb-8 rounded-2xl bg-flaeche p-6">
          <h2 className="text-xl font-bold">{anzahl ? `${anzahl.toLocaleString('de')} Sender warten auf dich` : 'Noch keine Sender'}</h2>
          <p className="mt-1 max-w-prose text-leise">
            {anzahl ? 'Such dir einen aus. Was du schaust, findest du danach hier wieder.' : 'Aktiviere eine Quelle oder füge deine eigene Playlist hinzu.'}
          </p>
          <button type="button" data-start className="knopf knopf-haupt mt-4" onClick={() => geheZu(anzahl ? 'sender' : 'quellen')}>
            {anzahl ? 'Sender ansehen' : 'Quelle hinzufügen'}
          </button>
        </div>
      )}

      {verlauf.length > 1 && (
        <section aria-labelledby="zuletzt" className="mb-8">
          <h2 id="zuletzt" className="mb-2 text-xl font-bold">
            Zuletzt gesehen
          </h2>
          <div className="-mx-1 flex gap-1 overflow-x-auto p-1">
            {verlauf.slice(1, 21).map((v) => (
              <Kachel key={v.sender.id} sender={v.sender} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="favoriten">
        <h2 id="favoriten" className="mb-2 text-xl font-bold">
          Favoriten
        </h2>
        {favoriten.length ? (
          <div className="flex flex-wrap gap-1">
            {favoriten.map((f) => (
              <Kachel key={f.sender.id} sender={f.sender} />
            ))}
          </div>
        ) : (
          <p className="text-leise">Tippe bei einem Sender auf den Stern, dann steht er hier.</p>
        )}
      </section>
    </Seite>
  );
}
