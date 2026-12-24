import { UNKLARE_PLATTE } from '../lib/logofarbe';
import { useLogo } from '../lib/logos';
import { senderbild } from '../lib/senderbild';
import type { Channel } from '../types';
import { Bild } from './Bild';

/** Das echte Logo auf passendem Grund. Nur wenn es keines gibt, das gezeichnete Senderbild. */
export function SenderLogo({ sender, className, rand = '10%' }: { sender: Channel; className: string; rand?: string }) {
  const { stand, geladen, fehler } = useLogo(sender);
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden shadow-[0_0_0_1px_rgb(255_255_255/0.09)] ${className}`}
      style={stand ? { background: stand.farbe?.platte ?? UNKLARE_PLATTE } : undefined}
      aria-hidden="true"
    >
      {stand ? (
        <span className="absolute inset-0" style={{ padding: stand.farbe?.deckend ? 0 : rand }}>
          <img
            key={`${stand.adresse}${stand.cors}`}
            src={stand.adresse}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            {...(stand.cors ? { crossOrigin: 'anonymous' as const } : {})}
            className={`h-full w-full object-contain transition-opacity duration-300 ${stand.fertig ? '' : 'opacity-0'}`}
            style={{
              transform: `scale(${stand.farbe?.zoom ?? 1})`,
              // Farben unbekannt: ein heller Rand hält auch farbige Logos auf dem mittleren Grund lesbar.
              ...(stand.cors ? {} : { filter: 'drop-shadow(0 0 0.5px #fff)' }),
            }}
            onLoad={(e) => geladen(e.currentTarget)}
            onError={fehler}
          />
        </span>
      ) : (
        <Bild bild={senderbild(sender)} />
      )}
    </span>
  );
}
