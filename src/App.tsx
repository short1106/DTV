import { App as NativeApp } from '@capacitor/app';
import { useEffect, useRef, useState } from 'react';
import { Bibliothek } from './ansichten/Bibliothek';
import { Einstellungen } from './ansichten/Einstellungen';
import { Hinweis, Onboarding } from './ansichten/Einstieg';
import { Anmeldung, Konto } from './ansichten/Konto';
import { Player } from './ansichten/Player';
import { Programm } from './ansichten/Programm';
import { Quellen } from './ansichten/Quellen';
import { Radio } from './ansichten/Radio';
import { Sender } from './ansichten/Sender';
import { Start } from './ansichten/Start';
import { Suche } from './ansichten/Suche';
import { VodDetail } from './ansichten/VodDetail';
import { VodPlayer } from './ansichten/VodPlayer';
import { KontextMenue } from './komponenten/KontextMenue';
import { Vorspann, Wortmarke } from './komponenten/Marke';
import { useJetzt } from './komponenten/SenderTeile';
import { Symbol } from './komponenten/Symbol';
import { type Ansicht, geheZu, useRoute, zurueck } from './lib/navigation';
import { useKonto } from './konto/konto';
import { istNativ } from './lib/nativ';
import { bewegeFokus, fokusStart, merkeFokus, type Richtung } from './lib/raum';
import { uhrzeit } from './lib/text';
import { findeSender, useApp } from './store';

/** Anmelde-Sperre: Ohne Dulidan-Konto gibt die App nichts frei. */
function Anmeldesperre() {
  return (
    <main className="hoehe rand-sicher overflow-auto">
      <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-6 py-8">
        <Wortmarke className="text-3xl" />
        <Anmeldung />
      </div>
    </main>
  );
}

const HAUPT: [Ansicht, string][] = [
  ['start', 'Start'],
  ['sender', 'Sender'],
  ['radio', 'Radio'],
  ['programm', 'Programm'],
  ['bibliothek', 'Bibliothek'],
];
const NEBEN: [Ansicht, string][] = [
  ['suche', 'Suche'],
  ['quellen', 'Quellen'],
  ['konto', 'Konto'],
  ['einstellungen', 'Einstellungen'],
];

const PFEILE: Record<string, Richtung> = { ArrowUp: 'hoch', ArrowDown: 'runter', ArrowLeft: 'links', ArrowRight: 'rechts' };

/** Behält der Text-Cursor die Pfeiltaste für sich? */
function brauchtPfeil(el: Element | null, richtung: Richtung): boolean {
  if (el instanceof HTMLSelectElement) return true;
  if (!(el instanceof HTMLInputElement) || richtung === 'hoch' || richtung === 'runter') return false;
  // E-Mail- und URL-Felder verraten die Cursorposition nicht: nur leere Felder verlassen.
  const { selectionStart: von, selectionEnd: bis, value } = el;
  if (von === null || bis === null) return value !== '';
  if (von !== bis) return true;
  return richtung === 'links' ? von > 0 : bis < value.length;
}

function useFernbedienung(tv: boolean, oeffneMenue: (senderId: string | null) => void): void {
  useEffect(() => {
    const menueFuer = (ziel: Element | null): void =>
      oeffneMenue(ziel?.closest<HTMLElement>('[data-sender]')?.dataset.sender ?? null);
    const taste = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const richtung = PFEILE[e.key];
      const aktiv = document.activeElement;
      if (richtung) {
        // Ohne Fokus scrollen die Pfeiltasten am PC wie gewohnt.
        if ((!tv && aktiv === document.body) || brauchtPfeil(aktiv, richtung)) return;
        if (bewegeFokus(richtung) || tv) e.preventDefault();
      } else if (e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') {
        e.preventDefault();
        zurueck();
      } else if (e.key === 'ContextMenu') {
        e.preventDefault();
        menueFuer(aktiv);
      }
    };
    const rechtsklick = (e: MouseEvent): void => {
      const ziel = e.target instanceof Element ? e.target : null;
      if (!ziel?.closest('[data-sender]')) return;
      e.preventDefault();
      menueFuer(ziel);
    };
    const nativesMenue = (): void => menueFuer(document.activeElement);
    const fokus = (e: FocusEvent): void => {
      if (e.target instanceof Element) merkeFokus(e.target);
    };
    addEventListener('keydown', taste);
    addEventListener('contextmenu', rechtsklick);
    addEventListener('dulidan:menue', nativesMenue);
    addEventListener('focusin', fokus);
    return () => {
      removeEventListener('keydown', taste);
      removeEventListener('contextmenu', rechtsklick);
      removeEventListener('dulidan:menue', nativesMenue);
      removeEventListener('focusin', fokus);
    };
  }, [tv, oeffneMenue]);

  useEffect(() => {
    if (!istNativ) return;
    const hoerer = NativeApp.addListener('backButton', () => {
      if (!zurueck()) void NativeApp.exitApp();
    });
    return () => void hoerer.then((h) => h.remove());
  }, []);
}

function Kopfzeile({ aktiv }: { aktiv: Ansicht }) {
  return (
    <header className="flex shrink-0 items-center gap-4 md:gap-8">
      <Wortmarke className="text-lg md:text-xl" />
      <nav aria-label="Hauptnavigation" data-gruppe className="flex min-w-0 flex-1 items-center gap-1 max-md:justify-end">
        {HAUPT.map(([ansicht, text]) => (
          <button
            key={ansicht}
            type="button"
            aria-current={ansicht === aktiv ? 'page' : undefined}
            onClick={() => geheZu(ansicht)}
            className={`min-h-[2.75rem] rounded-full px-5 font-semibold max-md:hidden ${ansicht === aktiv ? 'bg-text text-grund' : 'hover:bg-white/10'}`}
          >
            {text}
          </button>
        ))}
        <span className="flex-1 max-md:hidden" />
        {NEBEN.map(([ansicht, text]) => (
          <button
            key={ansicht}
            type="button"
            aria-label={text}
            title={text}
            aria-current={ansicht === aktiv ? 'page' : undefined}
            onClick={() => geheZu(ansicht)}
            className={`flex h-11 w-11 items-center justify-center rounded-full ${ansicht === aktiv ? 'bg-text text-grund' : 'hover:bg-white/10'} ${ansicht === 'suche' ? 'max-md:hidden' : ''}`}
          >
            <Symbol name={ansicht} />
          </button>
        ))}
      </nav>
      <time className="font-titel text-2xl font-extrabold tabular-nums max-md:hidden">{uhrzeit(useJetzt())}</time>
    </header>
  );
}

function Fussleiste({ aktiv }: { aktiv: Ansicht }) {
  return (
    <nav aria-label="Hauptnavigation" className="flex shrink-0 md:hidden">
      {[...HAUPT, ...NEBEN.slice(0, 1)].map(([ansicht, text]) => (
        <button
          key={ansicht}
          type="button"
          aria-current={ansicht === aktiv ? 'page' : undefined}
          onClick={() => geheZu(ansicht)}
          className={`flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[0.8rem] font-semibold ${ansicht === aktiv ? 'text-text' : 'text-leise'}`}
        >
          <Symbol name={ansicht} />
          {text}
        </button>
      ))}
    </nav>
  );
}

export function App() {
  const bereit = useApp((z) => z.bereit);
  const { bereit: kontoBereit, nutzer } = useKonto();
  const tv = useApp((z) => z.tv);
  const meldung = useApp((z) => z.meldung);
  const hinweisGelesen = useApp((z) => z.einstellungen.hinweisGelesen);
  const onboardingFertig = useApp((z) => z.einstellungen.onboardingFertig);
  const route = useRoute();
  const [menue, setMenue] = useState<{ senderId: string | null } | null>(null);
  const [oeffne] = useState(() => (senderId: string | null) => setMenue({ senderId }));
  const [schliesse] = useState(() => () => setMenue(null));
  useFernbedienung(tv, oeffne);

  useEffect(() => {
    document.documentElement.classList.toggle('tv', tv);
  }, [tv]);

  // Die Ansicht unter dem Player/Overlay bleibt erhalten, damit man danach an derselben Stelle weitermacht.
  const anfangsBasis: Ansicht =
    route.ansicht === 'player' ? 'sender' : route.ansicht === 'vod' || route.ansicht === 'vodplayer' ? 'bibliothek' : route.ansicht;
  const [basis, setBasis] = useState<Ansicht>(anfangsBasis);
  if (route.ansicht !== 'player' && route.ansicht !== 'vod' && route.ansicht !== 'vodplayer' && route.ansicht !== basis) setBasis(route.ansicht);
  const spielt = route.ansicht === 'player' && bereit ? findeSender(route.senderId) : null;
  const ueberlagerung =
    route.ansicht === 'player'
      ? spielt && <Player sender={spielt} />
      : route.ansicht === 'vod' && bereit
        ? <VodDetail vodId={route.vodId} />
        : route.ansicht === 'vodplayer' && bereit
          ? <VodPlayer vodId={route.vodId} folgeId={route.folge} />
          : null;
  const imPlayer = ueberlagerung != null;
  const letzterFokus = useRef<HTMLElement | null>(null);
  const stufe = !bereit || !kontoBereit
    ? 'laden'
    : !nutzer
      ? 'anmeldung'
      : !hinweisGelesen
        ? 'hinweis'
        : !onboardingFertig
          ? 'onboarding'
          : 'app';

  useEffect(() => {
    if (!imPlayer) return;
    return () => {
      // Erst nach dem Rendern, wenn die Liste wieder sichtbar ist.
      requestAnimationFrame(() => {
        const ziel = letzterFokus.current;
        if (ziel?.isConnected) ziel.focus({ preventScroll: true });
        else if (document.documentElement.classList.contains('tv')) fokusStart();
      });
    };
  }, [imPlayer]);

  // Am Fernseher liegt der Fokus nach jedem Ansichtswechsel im Inhalt.
  useEffect(() => {
    if (tv && !imPlayer && stufe !== 'laden') {
      const uhr = requestAnimationFrame(() => {
        if (document.activeElement !== letzterFokus.current || !letzterFokus.current) fokusStart();
      });
      return () => cancelAnimationFrame(uhr);
    }
    // imPlayer absichtlich nicht dabei: die Rückkehr aus dem Player regelt der Effekt darüber.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tv, basis, stufe]);

  if (stufe === 'laden') {
    return (
      <main className="hoehe flex items-center justify-center" aria-busy="true">
        <h1>
          <Wortmarke lebendig className="text-5xl md:text-7xl" />
        </h1>
      </main>
    );
  }
  if (stufe === 'anmeldung') return <Anmeldesperre />;
  if (stufe === 'hinweis') return <Hinweis />;
  if (stufe === 'onboarding') return <Onboarding />;

  const Inhalt = { start: Start, sender: Sender, radio: Radio, programm: Programm, bibliothek: Bibliothek, suche: Suche, quellen: Quellen, konto: Konto, einstellungen: Einstellungen }[basis];
  return (
    <>
      <Vorspann />
      <div
        className={`rand-sicher hoehe relative isolate flex flex-col gap-3 md:gap-5 ${imPlayer ? 'invisible' : ''}`}
        onFocus={(e) => {
          letzterFokus.current = e.target;
        }}
      >
        <Kopfzeile aktiv={basis} />
        <main className="min-h-0 min-w-0 flex-1">
          <div key={basis} className="aufblenden h-full">
            <Inhalt />
          </div>
        </main>
        <Fussleiste aktiv={basis} />
      </div>
      {ueberlagerung}
      {menue && <KontextMenue senderId={menue.senderId} schliessen={schliesse} />}
      <div role="status" className="rand-sicher pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center max-md:mb-16">
        {meldung && <p className="rein rounded-full bg-text px-6 py-3 font-semibold text-grund">{meldung.text}</p>}
      </div>
    </>
  );
}
