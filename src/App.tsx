import { App as NativeApp } from '@capacitor/app';
import { useEffect, useRef, useState } from 'react';
import { Einstellungen } from './ansichten/Einstellungen';
import { Hinweis, Onboarding } from './ansichten/Einstieg';
import { Anmeldung, Konto } from './ansichten/Konto';
import { Player } from './ansichten/Player';
import { Quellen } from './ansichten/Quellen';
import { Sender } from './ansichten/Sender';
import { Start } from './ansichten/Start';
import { Suche } from './ansichten/Suche';
import { KontextMenue } from './komponenten/KontextMenue';
import { Symbol } from './komponenten/Symbol';
import { type Ansicht, geheZu, useRoute, zurueck } from './lib/navigation';
import { useKonto } from './konto/konto';
import { istNativ } from './lib/nativ';
import { bewegeFokus, fokusStart, merkeFokus, type Richtung } from './lib/raum';
import { findeSender, useApp } from './store';

/** Anmelde-Sperre: Ohne Dulidan-Konto gibt die App nichts frei. */
function Anmeldesperre() {
  return (
    <main className="hoehe rand-sicher overflow-auto">
      <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center gap-6 py-8">
        <h1 className="text-3xl font-extrabold tracking-tight">
          Dulidan <span className="font-light">TV</span>
        </h1>
        <Anmeldung />
      </div>
    </main>
  );
}

const NAV: [Ansicht, string][] = [
  ['start', 'Start'],
  ['sender', 'Sender'],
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

function Navigation({ aktiv }: { aktiv: Ansicht }) {
  return (
    <nav
      aria-label="Hauptnavigation"
      data-gruppe
      className="flex shrink-0 gap-1 max-md:justify-around max-md:border-t max-md:border-linie max-md:pt-2 md:w-[11.500rem] md:flex-col"
    >
      <p className="mb-4 px-3 text-xl font-extrabold tracking-tight max-md:hidden" aria-hidden="true">
        Dulidan <span className="font-light">TV</span>
      </p>
      {NAV.map(([ansicht, text]) => (
        <button
          key={ansicht}
          type="button"
          aria-current={ansicht === aktiv ? 'page' : undefined}
          onClick={() => geheZu(ansicht)}
          className={`balken flex items-center gap-3 rounded-lg hover:bg-flaeche max-md:min-w-0 max-md:flex-col max-md:gap-1 max-md:px-1 max-md:py-1 max-md:text-[0.7rem] md:min-h-[2.900rem] md:px-3 ${ansicht === aktiv ? 'font-semibold text-cyan' : 'text-leise'} ${ansicht === 'konto' ? 'max-md:hidden' : ''}`}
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

  // Die Ansicht unter dem Player bleibt erhalten, damit man danach an derselben Stelle weitermacht.
  const [basis, setBasis] = useState<Ansicht>(route.ansicht === 'player' ? 'sender' : route.ansicht);
  if (route.ansicht !== 'player' && route.ansicht !== basis) setBasis(route.ansicht);
  const spielt = route.ansicht === 'player' && bereit ? findeSender(route.senderId) : null;
  const imPlayer = spielt !== null;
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
        <h1 className="text-3xl font-extrabold tracking-tight">Dulidan TV</h1>
      </main>
    );
  }
  if (stufe === 'anmeldung') return <Anmeldesperre />;
  if (stufe === 'hinweis') return <Hinweis />;
  if (stufe === 'onboarding') return <Onboarding />;

  const Inhalt = { start: Start, sender: Sender, suche: Suche, quellen: Quellen, konto: Konto, einstellungen: Einstellungen }[basis];
  return (
    <>
      <div
        className={`rand-sicher hoehe flex gap-4 max-md:flex-col-reverse max-md:gap-2 md:gap-8 ${imPlayer ? 'invisible' : ''}`}
        onFocus={(e) => {
          letzterFokus.current = e.target;
        }}
      >
        <Navigation aktiv={basis} />
        <main className="min-h-0 min-w-0 flex-1">
          <Inhalt />
        </main>
      </div>
      {spielt && <Player key={spielt.id} sender={spielt} />}
      {menue && <KontextMenue senderId={menue.senderId} schliessen={schliesse} />}
      <div role="status" className="rand-sicher pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center max-md:mb-16">
        {meldung && <p className="rounded-xl bg-text px-5 py-3 font-semibold text-grund">{meldung.text}</p>}
      </div>
    </>
  );
}
