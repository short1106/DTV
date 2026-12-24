import { get, set, del, createStore } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { istNativ, sichererSpeicher } from '../lib/nativ';
import { abonniere as abonniereApp, lies, melde, uebernimmAbgleich } from '../store';
import type { Channel, FavoritEintrag, VerlaufEintrag } from '../types';
import { type Aenderung, gleicheAb } from './abgleich';
import { type AppStatus, createKonto, type Freund, type Konto, type KontoZustand } from './dulidan-konto.js';

/** Öffentliche Verbindungsdaten des gemeinsamen Dulidan-Kontos. Der Schlüssel ist ausdrücklich zur Veröffentlichung gedacht. */
const VERBINDUNG = {
  url: import.meta.env.VITE_DULIDAN_URL ?? 'https://oltvnlvyfhhlfoiytgoa.supabase.co',
  key: 'sb_publishable_PJFNgkv5DSSUpgxoOMMJ_A_pWm2YmrP',
  /** Fester Name im Tresor. Nie ändern, sonst sind gespeicherte Daten nicht mehr auffindbar. */
  app: 'tv',
};

export interface KontoAnsicht {
  bereit: boolean;
  nutzer: { email: string; name: string } | null;
  rolle: string | null;
  code: string | null;
  freunde: Freund[];
  serverZeit: number;
  abgleich: { laeuft: boolean; zuletzt: number | null; fehler: string | null };
}

const LEER: KontoAnsicht = {
  bereit: false,
  nutzer: null,
  rolle: null,
  code: null,
  freunde: [],
  serverZeit: 0,
  abgleich: { laeuft: false, zuletzt: null, fehler: null },
};

let ansicht = LEER;
const hoerer = new Set<() => void>();
function setze(teil: Partial<KontoAnsicht>): void {
  ansicht = { ...ansicht, ...teil };
  for (const fn of hoerer) fn();
}
export function useKonto(): KontoAnsicht {
  return useSyncExternalStore(
    (fn) => {
      hoerer.add(fn);
      return () => hoerer.delete(fn);
    },
    () => ansicht,
  );
}

const fehlerText = (e: unknown): string =>
  e instanceof TypeError ? 'Der Dulidan-Server ist nicht erreichbar. Prüfe deine Internetverbindung.' : e instanceof Error ? e.message : 'Unbekannter Fehler';

/* ---------- Sitzung ablegen: APK im Keystore, Browser nur auf Wunsch dauerhaft ---------- */

const SITZUNG = 'sitzung';
const sitzungsDb = createStore('dulidan-konto', 'konto');
let dauerhaft = false;
let gesichert = '';

async function sichereSitzung(): Promise<void> {
  const text = JSON.stringify(konto.export());
  if (text === gesichert) return;
  gesichert = text;
  if (text === 'null') {
    sessionStorage.removeItem(SITZUNG);
    if (istNativ) await sichererSpeicher.loeschen({ name: SITZUNG });
    else await del(SITZUNG, sitzungsDb);
  } else if (istNativ) await sichererSpeicher.schreiben({ name: SITZUNG, wert: text });
  else if (dauerhaft) await set(SITZUNG, text, sitzungsDb);
  else sessionStorage.setItem(SITZUNG, text);
}

async function ladeSitzung(): Promise<KontoZustand | null> {
  try {
    let text: string | null | undefined;
    if (istNativ) text = (await sichererSpeicher.lesen({ name: SITZUNG })).wert;
    else {
      text = await get<string>(SITZUNG, sitzungsDb);
      dauerhaft = Boolean(text);
      text ??= sessionStorage.getItem(SITZUNG);
    }
    return text ? (JSON.parse(text) as KontoZustand) : null;
  } catch {
    return null;
  }
}

let konto: Konto = createKonto(VERBINDUNG);

/** Führt eine Server-Aktion aus und sichert danach das eventuell erneuerte Token. */
async function mitSitzung<T>(aktion: () => Promise<T>): Promise<T> {
  try {
    return await aktion();
  } finally {
    await sichereSitzung().catch(() => undefined);
    if (ansicht.nutzer && !konto.signedIn) {
      setze({ ...LEER, bereit: true });
      melde('Deine Dulidan-Anmeldung ist abgelaufen. Melde dich neu an.');
    }
  }
}

/* ---------- Abgleich ---------- */

interface Gleichstand {
  srv: string;
  basis: Map<string, string>;
}

type Kern = Pick<Channel, 'id' | 'name' | 'url' | 'logo' | 'group' | 'tvgId' | 'badges' | 'nummer' | 'land'>;

const kern = (s: Channel): Kern => ({
  id: s.id,
  name: s.name,
  url: s.url,
  logo: s.logo,
  group: s.group,
  tvgId: s.tvgId,
  badges: s.badges,
  nummer: s.nummer,
  land: s.land,
});

const ausKern = (k: Kern): Channel => ({ ...k, quelleId: 'konto', status: 'unbekannt', zuletztGeprueft: null });

/** Schlüssel „art:kennung" → JSON. Geräteeigenes (Dateien, Prüfstatus, Einstellungen) bleibt draußen. */
function lokalerStand(): Map<string, string> {
  const z = lies();
  const stand = new Map<string, string>();
  for (const f of z.favoriten) stand.set(`fav:${f.sender.id}`, JSON.stringify({ sender: kern(f.sender), zeit: f.hinzugefuegt }));
  for (const v of z.verlauf) stand.set(`verlauf:${v.sender.id}`, JSON.stringify({ sender: kern(v.sender), zeit: v.zuletztGesehen }));
  for (const q of z.quellen) if (q.url && q.aktiv) stand.set(`quelle:${q.url}`, JSON.stringify({ name: q.name }));
  return stand;
}

const zeitVon = (json: string): number => (JSON.parse(json) as { zeit?: number }).zeit ?? 0;

function teile(schluessel: string): [string, string] {
  const i = schluessel.indexOf(':');
  return [schluessel.slice(0, i), schluessel.slice(i + 1)];
}

function wendeAn(stand: ReadonlyMap<string, string>): void {
  const favoriten: FavoritEintrag[] = [];
  const verlauf: VerlaufEintrag[] = [];
  const quellen: { url: string; name: string }[] = [];
  for (const [schluessel, json] of stand) {
    const [art, kennung] = teile(schluessel);
    if (art === 'quelle') quellen.push({ url: kennung, name: (JSON.parse(json) as { name: string }).name });
    else {
      const { sender, zeit } = JSON.parse(json) as { sender: Kern; zeit: number };
      if (art === 'fav') favoriten.push({ sender: ausKern(sender), hinzugefuegt: zeit });
      if (art === 'verlauf') verlauf.push({ sender: ausKern(sender), zuletztGesehen: zeit });
    }
  }
  uebernimmAbgleich({ favoriten, verlauf, quellen });
}

const gleich = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): boolean =>
  a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

export async function gleicheKontoAb(): Promise<void> {
  const nutzer = konto.user;
  if (!nutzer || ansicht.abgleich.laeuft || !lies().bereit) return;
  setze({ abgleich: { ...ansicht.abgleich, laeuft: true, fehler: null } });
  try {
    const ablageName = `stand:${nutzer.id}`;
    const vorher = (await get<Gleichstand>(ablageName, sitzungsDb)) ?? { srv: '', basis: new Map<string, string>() };
    const zeilen = await mitSitzung(() => konto.pull(vorher.srv));
    const fern = zeilen.flatMap((z): Aenderung[] => {
      const o = z.obj as { k?: string; w?: unknown; del?: boolean };
      return o.k ? [{ schluessel: `${z.kind}:${o.k}`, wert: o.del || z.deleted ? null : JSON.stringify(o.w) }] : [];
    });
    const lokal = lokalerStand();
    const ergebnis = gleicheAb(lokal, vorher.basis, fern, (_k, l, f) => (zeitVon(f) > zeitVon(l) ? f : l));
    if (!gleich(lokal, ergebnis.lokal)) wendeAn(ergebnis.lokal);
    await mitSitzung(() =>
      konto.putMany(
        ergebnis.senden.map(({ schluessel, wert }) => {
          const [kind, natural] = teile(schluessel);
          return {
            kind,
            natural,
            obj: wert === null ? { k: natural, del: true } : { k: natural, w: JSON.parse(wert) as unknown },
            deleted: wert === null,
          };
        }),
      ),
    );
    const srv = zeilen[zeilen.length - 1]?.srv ?? vorher.srv;
    await set(ablageName, { srv, basis: ergebnis.basis } satisfies Gleichstand, sitzungsDb);
    setze({ abgleich: { laeuft: false, zuletzt: Date.now(), fehler: null } });
  } catch (e) {
    setze({ abgleich: { ...ansicht.abgleich, laeuft: false, fehler: fehlerText(e) } });
  }
}

/* ---------- Online-Status und Freunde ---------- */

function eigenerStatus(): AppStatus {
  const { einstellungen, spielt } = lies();
  if (einstellungen.sichtbarkeit === 'unsichtbar') return { off: true };
  if (einstellungen.sichtbarkeit === 'alles' && spielt) return { what: 'schaut', detail: spielt.name.slice(0, 120) };
  return {};
}

async function herzschlag(): Promise<void> {
  if (!konto.signedIn) return;
  const versteckt = document.visibilityState === 'hidden' && !lies().spielt;
  // Der nächste Herzschlag kommt ohnehin, ein Aussetzer ist kein Fehler für den Nutzer.
  await mitSitzung(() => (versteckt ? konto.clearStatus() : konto.setStatus(eigenerStatus()))).catch(() => undefined);
}

export async function ladeFreunde(): Promise<void> {
  if (!konto.signedIn) return;
  try {
    const antwort = await mitSitzung(() => konto.friends());
    setze({ code: antwort.code, freunde: antwort.friends, serverZeit: Date.parse(antwort.now) });
  } catch {
    // Alte Liste stehen lassen, beim nächsten Mal klappt es wieder.
  }
}

export async function freundHinzufuegen(code: string): Promise<{ ok: boolean; text: string }> {
  try {
    const a = await mitSitzung(() => konto.addFriend(code));
    if (!a.ok) return { ok: false, text: a.error ?? 'Das hat nicht geklappt.' };
    await ladeFreunde();
    const name = a.name || 'Dein Freund';
    return { ok: true, text: a.status === 'accepted' ? `${name} und du seid jetzt Freunde.` : `Anfrage an ${name} gesendet.` };
  } catch (e) {
    return { ok: false, text: fehlerText(e) };
  }
}

export async function freundAktion(id: string, aktion: 'annehmen' | 'entfernen'): Promise<void> {
  try {
    await mitSitzung(() => (aktion === 'annehmen' ? konto.acceptFriend(id) : konto.removeFriend(id)));
    await ladeFreunde();
  } catch (e) {
    melde(fehlerText(e));
  }
}

/* ---------- Anmelden und Abmelden ---------- */

async function nachAnmeldung(): Promise<void> {
  const u = konto.user;
  if (!u) return;
  setze({ bereit: true, nutzer: { email: u.email, name: u.name } });
  void herzschlag();
  void ladeFreunde();
  void gleicheKontoAb();
  try {
    const rollen = (await mitSitzung(() => konto.rest('GET', 'roles?select=role'))) as { role: string }[] | null;
    setze({ rolle: rollen?.[0]?.role ?? null });
  } catch {
    // Das Abzeichen ist nur Schmuck.
  }
}

export type AnmeldeErgebnis = { art: 'ok' } | { art: 'bestaetigen' } | { art: 'fehler'; text: string };

export async function meldeAn(o: {
  email: string;
  passwort: string;
  /** Gesetzt beim Registrieren */
  name?: string;
  merken: boolean;
}): Promise<AnmeldeErgebnis> {
  try {
    if (o.name !== undefined) {
      const r = await konto.signUp(o.email, o.passwort, o.name);
      if (r.confirm) return { art: 'bestaetigen' };
    } else await konto.signIn(o.email, o.passwort);
    dauerhaft = o.merken;
    await sichereSitzung();
    void nachAnmeldung();
    return { art: 'ok' };
  } catch (e) {
    return { art: 'fehler', text: fehlerText(e) };
  }
}

export async function meldeAb(): Promise<void> {
  await konto.clearStatus().catch(() => undefined);
  await konto.signOut();
  await sichereSitzung();
  setze({ ...LEER, bereit: true });
}

let gestartet = false;

export async function starteKonto(): Promise<void> {
  if (gestartet) return;
  gestartet = true;
  const sitzung = await ladeSitzung();
  if (sitzung) {
    konto = createKonto({ ...VERBINDUNG, state: sitzung });
    gesichert = JSON.stringify(sitzung);
    void nachAnmeldung();
  } else setze({ bereit: true });

  setInterval(() => void herzschlag(), 60_000);
  setInterval(() => void gleicheKontoAb(), 5 * 60_000);
  document.addEventListener('visibilitychange', () => {
    void herzschlag();
    if (document.visibilityState === 'visible') void gleicheKontoAb();
  });

  // Änderungen mit etwas Abstand hochladen, neuer Sender sofort im Status.
  let letzter = lies();
  let uhr: ReturnType<typeof setTimeout> | undefined;
  abonniereApp(() => {
    const neu = lies();
    const alt = letzter;
    letzter = neu;
    if (neu.spielt !== alt.spielt || neu.einstellungen.sichtbarkeit !== alt.einstellungen.sichtbarkeit) void herzschlag();
    if (konto.signedIn && (neu.favoriten !== alt.favoriten || neu.verlauf !== alt.verlauf || neu.quellen !== alt.quellen)) {
      clearTimeout(uhr);
      uhr = setTimeout(() => void gleicheKontoAb(), 4000);
    }
  });
}
