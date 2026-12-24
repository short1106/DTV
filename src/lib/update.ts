import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { melde } from '../store';
import { appUpdate, istNativ, nativHoleText } from './nativ';
import { istNeuer } from './version';

export const APP_VERSION = __APP_VERSION__;

const RELEASE = 'https://api.github.com/repos/short1106/DTV/releases/latest';
const STUNDE = 3_600_000;

export type UpdateStand =
  | { art: 'ruhe'; geprueft: number | null }
  | { art: 'sucht' }
  | { art: 'bereit'; version: string | null; hinweis: string | null }
  | { art: 'laedt'; prozent: number }
  | { art: 'fehler'; text: string };

let stand: UpdateStand = { art: 'ruhe', geprueft: null };
const hoerer = new Set<() => void>();
function setze(neu: UpdateStand): void {
  stand = neu;
  for (const fn of hoerer) fn();
}
export function useUpdate(): UpdateStand {
  return useSyncExternalStore(
    (fn) => {
      hoerer.add(fn);
      return () => hoerer.delete(fn);
    },
    () => stand,
  );
}

let apkUrl: string | null = null;
let webNeuStarten: ((neuLaden?: boolean) => Promise<void>) | null = null;
let registrierung: ServiceWorkerRegistration | null = null;

function meldeBereit(version: string | null): void {
  if (stand.art !== 'bereit') melde('Ein Update ist da. Du findest es auf der Startseite.');
  setze({ art: 'bereit', version, hinweis: null });
}

async function sucheApk(): Promise<void> {
  const { status, text } = await nativHoleText(RELEASE, 15_000);
  // Noch keine Veröffentlichung vorhanden
  if (status === 404) return setze({ art: 'ruhe', geprueft: Date.now() });
  if (status !== 200) throw new Error('Der Update-Server antwortet nicht.');
  const release = JSON.parse(text) as { tag_name: string; assets: { name: string; browser_download_url: string }[] };
  const apk = release.assets.find((a) => a.name.endsWith('.apk'));
  if (apk && istNeuer(release.tag_name, APP_VERSION)) {
    apkUrl = apk.browser_download_url;
    meldeBereit(release.tag_name.replace(/^v/i, ''));
  } else setze({ art: 'ruhe', geprueft: Date.now() });
}

export async function sucheUpdate(): Promise<void> {
  if (stand.art === 'sucht' || stand.art === 'laedt' || stand.art === 'bereit') return;
  setze({ art: 'sucht' });
  try {
    if (istNativ) return await sucheApk();
    await registrierung?.update();
    // Findet der Browser etwas, meldet sich onNeedRefresh nach dem Herunterladen.
    if ((stand as UpdateStand).art === 'sucht') setze({ art: 'ruhe', geprueft: Date.now() });
  } catch {
    setze({ art: 'fehler', text: 'Die Update-Suche hat nicht geklappt. Prüfe deine Internetverbindung.' });
  }
}

export async function installiereUpdate(): Promise<void> {
  if (!istNativ) {
    await webNeuStarten?.(true);
    return;
  }
  if (!apkUrl || stand.art !== 'bereit') return;
  const { version } = stand;
  setze({ art: 'laedt', prozent: 0 });
  const abo = await appUpdate.addListener('fortschritt', ({ prozent }) => setze({ art: 'laedt', prozent }));
  try {
    const { ergebnis } = await appUpdate.installiere({ url: apkUrl });
    setze({
      art: 'bereit',
      version,
      hinweis:
        ergebnis === 'erlaubnisFehlt'
          ? 'Erlaube Dulidan TV einmalig das Installieren: Einstellungen, Mein Fire TV, Entwickleroptionen, Unbekannte Apps installieren. Drücke danach hier noch einmal.'
          : 'Bestätige die Installation im Android-Fenster. Deine Daten bleiben erhalten.',
    });
  } catch {
    setze({ art: 'bereit', version, hinweis: 'Das Herunterladen hat nicht geklappt. Versuche es noch einmal.' });
  } finally {
    await abo.remove();
  }
}

export function starteUpdateSuche(): void {
  if (istNativ) {
    setTimeout(() => void sucheUpdate(), 5000);
    setInterval(() => void sucheUpdate(), 6 * STUNDE);
    return;
  }
  if (!import.meta.env.PROD) return;
  webNeuStarten = registerSW({
    onNeedRefresh: () => meldeBereit(null),
    onRegisteredSW: (_url, r) => {
      registrierung = r ?? null;
    },
  });
  setInterval(() => {
    if (navigator.onLine) void sucheUpdate();
  }, STUNDE);
}
