import { spieleAb, geheZu } from '../lib/navigation';
import { findeSender, melde, pruefe, schalteFavorit, useApp } from '../store';
import { Dialog } from './Dialog';

export function KontextMenue({ senderId, schliessen }: { senderId: string | null; schliessen: () => void }) {
  const favorit = useApp((z) => (senderId ? z.favoritIds.has(senderId) : false));
  const spielt = useApp((z) => z.spielt);
  const sender = senderId ? findeSender(senderId) : null;
  const punkte: [string, () => void][] = sender
    ? [
        ...(spielt?.id === sender.id ? [] : [['Abspielen', () => spieleAb(sender.id)] as [string, () => void]]),
        [favorit ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen', () => schalteFavorit(sender)],
        ['Erreichbarkeit prüfen', () => void pruefe([sender])],
        [
          'Stream-Adresse kopieren',
          () => {
            navigator.clipboard
              .writeText(sender.url)
              .then(() => melde('Stream-Adresse kopiert'))
              .catch(() => melde('Kopieren ist auf diesem Gerät nicht erlaubt'));
          },
        ],
      ]
    : [
        ['Sender', () => geheZu('sender')],
        ['Suche', () => geheZu('suche')],
        ['Quellen verwalten', () => geheZu('quellen')],
        ['Einstellungen', () => geheZu('einstellungen')],
      ];
  return (
    <Dialog titel={sender?.name ?? 'Menü'} schliessen={schliessen}>
      <div className="flex flex-col gap-2">
        {punkte.map(([text, aktion]) => (
          <button
            key={text}
            type="button"
            className="knopf balken justify-start"
            onClick={() => {
              schliessen();
              aktion();
            }}
          >
            {text}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
