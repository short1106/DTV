import { useSyncExternalStore } from 'react';
import { ladeEpg } from './lib/epg';
import { istTv } from './lib/geraet';
import { dedupliziere, parseM3u } from './lib/m3u';
import { artAusStatus, FEHLERTEXT, type FehlerArt, fetchMitLimit, holeText, NetzFehler } from './lib/netz';
import { pruefeSender } from './lib/pruefung';
import { ladeEinstellungen, sichereEinstellungen, speicher } from './lib/speicher';
import { proxyZiel } from './lib/proxy';
import { hash, hostVon, normalisiereUrl } from './lib/url';
import { kontoProblem, leseKonto, m3uUrl, playerApiUrl, type XtreamLogin, xtreamId } from './lib/xtream';
import { vorschlagsQuellen } from './lib/vorschlaege';
import { mergeSchluessel, vereine } from './lib/vod/normalisierung';
import {
  leseFilme,
  leseKategorien,
  leseSerien,
  leseSerienInfo,
  serienInfoUrl,
  serienUrl,
  vodKategorienUrl,
  vodStreamsUrl,
} from './lib/vod/xtream-vod';
import { archiveMetadatenUrl, ARCHIVE_QUELLE, archiveSucheUrl, leseArchive, waehleMp4 } from './lib/vod/archive';
import { leseMediathek, MEDIATHEK_QUELLE, mediathekAnfrage } from './lib/vod/mediathek';
import { leseTmdbTreffer, type TmdbTreffer, tmdbSucheUrl } from './lib/vod/tmdb';
import type {
  Channel,
  FavoritEintrag,
  PlaylistSource,
  Programm,
  Pruefergebnis,
  SenderStatus,
  Settings,
  VerlaufEintrag,
  VodFolge,
  VodFortschritt,
  VodItem,
  VodStaffel,
  VodVerlaufEintrag,
} from './types';

export type Ladezustand = { art: 'laedt' } | { art: 'fehler'; grund: FehlerArt | null; text: string };

export interface Zustand {
  bereit: boolean;
  einstellungen: Settings;
  tv: boolean;
  quellen: PlaylistSource[];
  laden: Record<string, Ladezustand>;
  /** Zusammengeführte, deduplizierte Sender aller aktiven Quellen */
  sender: Channel[];
  favoriten: FavoritEintrag[];
  favoritIds: ReadonlySet<string>;
  verlauf: VerlaufEintrag[];
  epg: ReadonlyMap<string, Programm[]>;
  epgStatus: { laedt: boolean; geladen: number | null; fehler: string | null };
  pruefung: { laeuft: boolean; fertig: number; gesamt: number };
  spielt: Channel | null;
  meldung: { text: string; id: number } | null;
  vod: { items: VodItem[]; status: 'leer' | 'laedt' | 'fertig' | 'fehler'; geladen: number | null; fehler: string | null };
  vodVerlauf: VodVerlaufEintrag[];
}

const start = ladeEinstellungen();

let zustand: Zustand = {
  bereit: false,
  einstellungen: start,
  tv: istTv(start.tvModus),
  quellen: [],
  laden: {},
  sender: [],
  favoriten: [],
  favoritIds: new Set(),
  verlauf: [],
  epg: new Map(),
  epgStatus: { laedt: false, geladen: null, fehler: null },
  pruefung: { laeuft: false, fertig: 0, gesamt: 0 },
  spielt: null,
  meldung: null,
  vod: { items: [], status: 'leer', geladen: null, fehler: null },
  vodVerlauf: [],
};

const hoerer = new Set<() => void>();

export const lies = (): Zustand => zustand;

export function abonniere(fn: () => void): () => void {
  hoerer.add(fn);
  return () => hoerer.delete(fn);
}

function setze(teil: Partial<Zustand>): void {
  zustand = { ...zustand, ...teil };
  for (const fn of hoerer) fn();
}

/** Der Selektor muss stabile Referenzen liefern (Felder des Zustands, keine neu gebauten Objekte). */
export function useApp<T>(waehle: (z: Zustand) => T): T {
  return useSyncExternalStore(abonniere, () => waehle(zustand));
}

let meldungsNr = 0;
export function melde(text: string): void {
  const id = ++meldungsNr;
  setze({ meldung: { text, id } });
  setTimeout(() => {
    if (zustand.meldung?.id === id) setze({ meldung: null });
  }, 5000);
}

const ablage = (aktion: Promise<unknown>): void => {
  aktion.catch(() => melde('Speichern fehlgeschlagen. Ist der Speicher des Geräts voll?'));
};

/* ---------- Sender zusammenführen ---------- */

const jeQuelle = new Map<string, Channel[]>();
let pruefungen = new Map<string, Pruefergebnis>();

function mitStatus(s: Channel): Channel {
  const p = pruefungen.get(s.id);
  if (!p || (p.status === s.status && p.geprueft === s.zuletztGeprueft)) return s;
  return { ...s, status: p.status, zuletztGeprueft: p.geprueft };
}

function mische(): void {
  const alle = zustand.quellen.filter((q) => q.aktiv).flatMap((q) => jeQuelle.get(q.id) ?? []);
  setze({ sender: dedupliziere(alle).map(mitStatus) });
}

function uebernimmPruefungen(neu: ReadonlyMap<string, SenderStatus>): void {
  const geprueft = Date.now();
  for (const [id, status] of neu) pruefungen.set(id, { status, geprueft });
  setze({
    sender: zustand.sender.map(mitStatus),
    favoriten: zustand.favoriten.map((f) => ({ ...f, sender: mitStatus(f.sender) })),
    verlauf: zustand.verlauf.map((v) => ({ ...v, sender: mitStatus(v.sender) })),
  });
  ablage(speicher.sicherePruefungen(pruefungen));
}

export function meldeSenderStatus(id: string, status: SenderStatus): void {
  if (pruefungen.get(id)?.status !== status) uebernimmPruefungen(new Map([[id, status]]));
}

export function findeSender(id: string): Channel | null {
  return (
    zustand.sender.find((s) => s.id === id) ??
    zustand.favoriten.find((f) => f.sender.id === id)?.sender ??
    zustand.verlauf.find((v) => v.sender.id === id)?.sender ??
    null
  );
}

/* ---------- Start ---------- */

const TAG = 86_400_000;

export async function starte(): Promise<void> {
  try {
    const [quellen, favoriten, verlauf, gesichertePruefungen, epg, vodVerlauf] = await Promise.all([
      speicher.ladeQuellen(),
      speicher.ladeFavoriten(),
      speicher.ladeVerlauf(),
      speicher.ladePruefungen(),
      speicher.ladeEpg(),
      speicher.ladeVodVerlauf(),
    ]);
    pruefungen = gesichertePruefungen ?? new Map();
    vodVerlaufIndex = new Map((vodVerlauf ?? []).map((v) => [v.schluessel, v]));
    const aktuelle = quellen ?? vorschlagsQuellen();
    await Promise.all(
      aktuelle
        .filter((q) => q.aktiv)
        .map(async (q) => {
          jeQuelle.set(q.id, (await speicher.ladeSender(q.id)) ?? []);
        }),
    );
    const favs = (favoriten ?? []).map((f) => ({ ...f, sender: mitStatus(f.sender) }));
    const epgPasst = epg && epg.url === zustand.einstellungen.epgUrl;
    setze({
      quellen: aktuelle,
      favoriten: favs,
      favoritIds: new Set(favs.map((f) => f.sender.id)),
      verlauf: (verlauf ?? []).map((v) => ({ ...v, sender: mitStatus(v.sender) })),
      vodVerlauf: vodVerlauf ?? [],
      ...(epgPasst ? { epg: epg.programme, epgStatus: { laedt: false, geladen: epg.geladen, fehler: null } } : {}),
    });
    mische();
  } catch {
    setze({ quellen: vorschlagsQuellen() });
    melde('Der Browser erlaubt keinen Speicher (privater Modus?). Änderungen gehen beim Schließen verloren.');
  }
  deaktiviereAbgelaufene();
  setze({ bereit: true });
  void hintergrund();
}

async function hintergrund(): Promise<void> {
  // Erst die Oberfläche, dann das Netz.
  await new Promise((ok) => setTimeout(ok, 3000));
  if (!navigator.onLine) return;
  for (const q of zustand.quellen) {
    if (q.aktiv && q.url && Date.now() - (q.zuletztGeladen ?? 0) > TAG) await ladeQuelle(q.id, { still: true });
  }
  const { epgUrl, autoPruefung } = zustand.einstellungen;
  if (epgUrl && Date.now() - (zustand.epgStatus.geladen ?? 0) > TAG / 4) await aktualisiereEpg();
  if (autoPruefung) await starteAutoPruefung();
}


/** Abgelaufene eigene Xtream-Zugänge automatisch abschalten (bleiben sichtbar, aber inaktiv). */
function deaktiviereAbgelaufene(): void {
  let geaendert = false;
  const quellen = zustand.quellen.map((q) => {
    if (q.aktiv && q.xtream?.ablauf != null && q.xtream.ablauf < Date.now()) {
      geaendert = true;
      return { ...q, aktiv: false };
    }
    return q;
  });
  if (geaendert) {
    setzeQuellen(quellen);
    mische();
  }
}

/* ---------- Einstellungen ---------- */

export function setzeEinstellungen(teil: Partial<Settings>): void {
  const einstellungen = { ...zustand.einstellungen, ...teil };
  sichereEinstellungen(einstellungen);
  setze({ einstellungen, tv: istTv(einstellungen.tvModus) });
}

/** Basis-URL des Stream-Proxys (Worker) oder leer, wenn keiner eingerichtet ist. */
export const proxyBasis = (): string => zustand.einstellungen.proxyUrl.trim();

/** Leitet eine Adresse über den Proxy, sofern einer eingetragen ist. */
const ueberProxyWenn = (aktiv: boolean, url: string): string => (aktiv && proxyBasis() ? proxyZiel(proxyBasis(), url) : url);

/* ---------- Quellen ---------- */

function setzeQuellen(quellen: PlaylistSource[]): void {
  setze({ quellen });
  ablage(speicher.sichereQuellen(quellen));
}

function aendereQuelle(id: string, teil: Partial<PlaylistSource>): void {
  setzeQuellen(zustand.quellen.map((q) => (q.id === id ? { ...q, ...teil } : q)));
}

function setzeLaden(id: string, wert: Ladezustand | null): void {
  const rest = Object.entries(zustand.laden).filter(([k]) => k !== id);
  setze({ laden: Object.fromEntries(wert ? [...rest, [id, wert]] : rest) });
}

async function uebernimmPlaylist(quelle: PlaylistSource, text: string): Promise<number> {
  const { sender } = parseM3u(text, quelle.id, quelle.url);
  if (!sender.length) throw new Error('In dieser Datei stehen keine Sender. Erwartet wird eine M3U-Playlist.');
  jeQuelle.set(quelle.id, sender);
  await speicher.sichereSender(quelle.id, sender);
  aendereQuelle(quelle.id, { zuletztGeladen: Date.now(), senderAnzahl: sender.length });
  mische();
  return sender.length;
}

export async function ladeQuelle(id: string, o: { still?: boolean; proxy?: boolean } = {}): Promise<boolean> {
  const quelle = zustand.quellen.find((q) => q.id === id);
  if (!quelle?.url || zustand.laden[id]?.art === 'laedt') return false;
  setzeLaden(id, { art: 'laedt' });
  try {
    const ueberProxy = o.proxy ?? zustand.einstellungen.proxyAktiv;
    const text = await holeText(ueberProxyWenn(ueberProxy, quelle.url));
    // Zwischenzeitlich gelöscht?
    if (!zustand.quellen.some((q) => q.id === id)) return false;
    const anzahl = await uebernimmPlaylist(quelle, text);
    setzeLaden(id, null);
    if (!o.still) {
      melde(`${quelle.name}: ${anzahl.toLocaleString('de')} Sender geladen`);
      // Neue Sender brauchen auch ihr Programm.
      if (zustand.einstellungen.epgUrl) void aktualisiereEpg();
    }
    return true;
  } catch (e) {
    const grund = e instanceof NetzFehler ? e.art : null;
    const text = grund ? `${FEHLERTEXT[grund].titel}. ${FEHLERTEXT[grund].text}` : e instanceof Error ? e.message : 'Unbekannter Fehler';
    // Beim stillen Auffrischen bleibt einfach der gespeicherte Stand.
    setzeLaden(id, o.still && jeQuelle.get(id)?.length ? null : { art: 'fehler', grund, text });
    return false;
  }
}

export async function setzeQuelleAktiv(id: string, aktiv: boolean): Promise<void> {
  const quelle = zustand.quellen.find((q) => q.id === id);
  if (!quelle || quelle.aktiv === aktiv) return;
  aendereQuelle(id, { aktiv });
  if (!aktiv) {
    setzeLaden(id, null);
    mische();
    return;
  }
  if (!jeQuelle.has(id)) jeQuelle.set(id, (await speicher.ladeSender(id).catch(() => undefined)) ?? []);
  mische();
  if (quelle.url && !jeQuelle.get(id)?.length) await ladeQuelle(id);
}

/** Gibt eine Fehlermeldung zurück oder null bei Erfolg. */
export function fuegeUrlHinzu(url: string, name: string): string | null {
  let adresse: string;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
    // Hostname muss plausibel sein: mit Punkt (beispiel.de), localhost oder eine IP-Adresse.
    const plausibel = u.hostname.includes('.') || u.hostname === 'localhost' || u.hostname.startsWith('[');
    if (!/^https?:$/.test(u.protocol) || !plausibel) throw new Error();
    adresse = u.href;
  } catch {
    return 'Das ist keine gültige Adresse. Beispiel: https://beispiel.de/liste.m3u';
  }
  const vorhanden = zustand.quellen.find((q) => q.url && normalisiereUrl(q.url) === normalisiereUrl(adresse));
  if (vorhanden) {
    if (vorhanden.aktiv) return `Diese Adresse gibt es schon als „${vorhanden.name}“.`;
    void setzeQuelleAktiv(vorhanden.id, true);
    return null;
  }
  const id = hash(adresse);
  setzeQuellen([neueQuelle(id, name.trim() || hostVon(adresse), adresse, null), ...zustand.quellen]);
  void ladeQuelle(id);
  return null;
}

const neueQuelle = (id: string, name: string, url: string | null, dateiName: string | null): PlaylistSource => ({
  id,
  name,
  url,
  dateiName,
  aktiv: true,
  zuletztGeladen: null,
  vorschlag: false,
  senderAnzahl: 0,
});

/**
 * Fügt einen EIGENEN Xtream-Zugang als Quelle hinzu. Prüft erst das Konto (Ablauf, Status)
 * über player_api und lädt dann die Senderliste über get.php. Verarbeitet nur die vom
 * Nutzer selbst eingegebenen Zugangsdaten.
 */
export async function fuegeXtreamHinzu(login: XtreamLogin): Promise<string | null> {
  const id = xtreamId(login);
  if (zustand.quellen.some((q) => q.id === id && q.aktiv)) return 'Diesen Zugang gibt es schon.';
  const ueberProxy = zustand.einstellungen.proxyAktiv;
  const abruf = (url: string): string => ueberProxyWenn(ueberProxy, url);
  let konto;
  try {
    const roh: unknown = JSON.parse(await holeText(abruf(playerApiUrl(login))));
    konto = leseKonto(roh);
  } catch (e) {
    return e instanceof NetzFehler
      ? `${FEHLERTEXT[e.art].titel}. Stimmen Host, Benutzer und Passwort?`
      : 'Der Server hat unerwartet geantwortet. Stimmt die Adresse?';
  }
  if (!konto) return 'Benutzername oder Passwort stimmt nicht.';
  const problem = kontoProblem(konto);
  if (problem) return problem;

  const quelle: PlaylistSource = {
    id,
    name: `Xtream · ${hostVon(login.host)}`,
    url: m3uUrl(login),
    dateiName: null,
    aktiv: true,
    zuletztGeladen: null,
    vorschlag: false,
    senderAnzahl: 0,
    xtream: {
      host: login.host,
      username: login.username,
      password: login.password,
      ablauf: konto.ablauf,
      status: konto.status,
      maxVerbindungen: konto.maxVerbindungen,
    },
  };
  setzeQuellen([quelle, ...zustand.quellen.filter((q) => q.id !== id)]);
  const ok = await ladeQuelle(id, { proxy: ueberProxy });
  return ok ? null : 'Zugang gespeichert, aber die Senderliste ließ sich nicht laden. Versuche „Neu laden“.';
}

export async function importiereDatei(datei: File): Promise<void> {
  const id = hash(`datei:${datei.name}`);
  const quelle = neueQuelle(id, datei.name.replace(/\.m3u8?$/i, ''), null, datei.name);
  try {
    const text = await datei.text();
    if (!parseM3u(text, id).sender.length) throw new Error('In dieser Datei stehen keine Sender. Erwartet wird eine M3U-Playlist.');
    // Gleicher Dateiname ersetzt den alten Stand.
    setzeQuellen([quelle, ...zustand.quellen.filter((q) => q.id !== id)]);
    const anzahl = await uebernimmPlaylist(quelle, text);
    melde(`${quelle.name}: ${anzahl.toLocaleString('de')} Sender importiert`);
  } catch (e) {
    melde(e instanceof Error ? e.message : 'Die Datei ließ sich nicht lesen.');
  }
}

export function loescheQuelle(id: string): void {
  jeQuelle.delete(id);
  setzeLaden(id, null);
  setzeQuellen(zustand.quellen.filter((q) => q.id !== id));
  ablage(speicher.loescheSender(id));
  mische();
}

/* ---------- Favoriten und Verlauf ---------- */

function setzeFavoriten(favoriten: FavoritEintrag[]): void {
  setze({ favoriten, favoritIds: new Set(favoriten.map((f) => f.sender.id)) });
  ablage(speicher.sichereFavoriten(favoriten));
}

export function schalteFavorit(sender: Channel): void {
  setzeFavoriten(
    zustand.favoritIds.has(sender.id)
      ? zustand.favoriten.filter((f) => f.sender.id !== sender.id)
      : [{ sender, hinzugefuegt: Date.now() }, ...zustand.favoriten],
  );
}

const VERLAUF_MAX = 50;

function setzeVerlauf(verlauf: VerlaufEintrag[]): void {
  setze({ verlauf });
  ablage(speicher.sichereVerlauf(verlauf));
}

export function merkeGesehen(sender: Channel): void {
  setzeVerlauf(
    [{ sender, zuletztGesehen: Date.now() }, ...zustand.verlauf.filter((v) => v.sender.id !== sender.id)].slice(0, VERLAUF_MAX),
  );
}

export const leereVerlauf = (): void => setzeVerlauf([]);

export const setzeSpielt = (spielt: Channel | null): void => setze({ spielt });

/** Übernimmt den Stand aus dem Konto-Abgleich. */
export function uebernimmAbgleich(neu: {
  favoriten: FavoritEintrag[];
  verlauf: VerlaufEintrag[];
  quellen: { url: string; name: string }[];
}): void {
  setzeFavoriten(neu.favoriten.map((f) => ({ ...f, sender: mitStatus(f.sender) })).sort((a, b) => b.hinzugefuegt - a.hinzugefuegt));
  setzeVerlauf(
    neu.verlauf
      .map((v) => ({ ...v, sender: mitStatus(v.sender) }))
      .sort((a, b) => b.zuletztGesehen - a.zuletztGesehen)
      .slice(0, VERLAUF_MAX),
  );
  const gewuenscht = new Map(neu.quellen.map((q) => [q.url, q.name]));
  for (const q of zustand.quellen) {
    if (!q.url) continue;
    const soll = gewuenscht.has(q.url);
    gewuenscht.delete(q.url);
    if (soll !== q.aktiv) void setzeQuelleAktiv(q.id, soll);
  }
  for (const [url, name] of gewuenscht) fuegeUrlHinzu(url, name);
}

/* ---------- Programmführer ---------- */

export async function aktualisiereEpg(): Promise<void> {
  const { epgUrl, proxyAktiv } = zustand.einstellungen;
  if (!epgUrl) {
    setze({ epg: new Map(), epgStatus: { laedt: false, geladen: null, fehler: null } });
    ablage(speicher.loescheEpg());
    return;
  }
  if (zustand.epgStatus.laedt) return;
  setze({ epgStatus: { ...zustand.epgStatus, laedt: true, fehler: null } });
  try {
    const ids = [...zustand.sender, ...zustand.favoriten.map((f) => f.sender)].flatMap((s) => (s.tvgId ? [s.tvgId] : []));
    const programme = await ladeEpg(ueberProxyWenn(proxyAktiv, epgUrl), ids);
    const geladen = Date.now();
    setze({ epg: programme, epgStatus: { laedt: false, geladen, fehler: null } });
    ablage(speicher.sichereEpg({ url: epgUrl, geladen, programme }));
  } catch (e) {
    const fehler = e instanceof NetzFehler ? FEHLERTEXT[e.art].titel : 'Der Programmführer ließ sich nicht lesen';
    setze({ epgStatus: { ...zustand.epgStatus, laedt: false, fehler } });
  }
}

/* ---------- Health-Check ---------- */

let pruefAbbruch: AbortController | null = null;

export async function pruefe(liste: readonly Channel[], still = false): Promise<void> {
  if (pruefAbbruch || !liste.length) return;
  const steuerung = new AbortController();
  pruefAbbruch = steuerung;
  setze({ pruefung: { laeuft: true, fertig: 0, gesamt: liste.length } });
  let puffer = new Map<string, SenderStatus>();
  let fertig = 0;
  let tot = 0;
  // Gebündelt übernehmen, damit große Listen nicht bei jedem Sender neu gezeichnet werden.
  const leeren = (): void => {
    if (puffer.size) uebernimmPruefungen(puffer);
    puffer = new Map();
    setze({ pruefung: { laeuft: true, fertig, gesamt: liste.length } });
  };
  const uhr = setInterval(leeren, 2000);
  const proxyAn = zustand.einstellungen.proxyAktiv && proxyBasis() !== '';
  const ausgang = await pruefeSender(liste, {
    parallel: zustand.tv ? 3 : 8,
    signal: steuerung.signal,
    bereite: proxyAn ? (url) => proxyZiel(proxyBasis(), url) : undefined,
    ergebnis: (s, status) => {
      puffer.set(s.id, status);
      fertig++;
      if (status === 'tot') tot++;
    },
  });
  clearInterval(uhr);
  leeren();
  pruefAbbruch = null;
  setze({ pruefung: { laeuft: false, fertig, gesamt: liste.length } });
  if (still) return;
  if (ausgang === 'fertig') melde(`Prüfung fertig: ${fertig} Sender, davon ${tot} nicht erreichbar`);
  if (ausgang === 'offline') melde('Prüfung gestoppt: Deine Internetverbindung scheint unterbrochen.');
}

export function stoppePruefung(): void {
  pruefAbbruch?.abort();
}

/** Kleine Portion je Start, ältestes Ergebnis zuerst. Nicht bei Datensparmodus. */
async function starteAutoPruefung(): Promise<void> {
  const verbindung: unknown = 'connection' in navigator ? navigator.connection : null;
  const sparen = typeof verbindung === 'object' && verbindung && 'saveData' in verbindung && verbindung.saveData === true;
  if (sparen || zustand.spielt) return;
  const faellig = zustand.sender
    .filter((s) => Date.now() - (s.zuletztGeprueft ?? 0) > TAG)
    .sort((a, b) => (a.zuletztGeprueft ?? 0) - (b.zuletztGeprueft ?? 0))
    .slice(0, 300);
  await pruefe(faellig, true);
}

/* ---------- VOD-Bibliothek ---------- */

let vodVerlaufIndex = new Map<string, VodVerlaufEintrag>();
let vodLauf = 0;

function setzeVod(teil: Partial<Zustand['vod']>): void {
  setze({ vod: { ...zustand.vod, ...teil } });
}

const vodProxy = (url: string): string => ueberProxyWenn(zustand.einstellungen.proxyAktiv, url);

async function holeJson(url: string, init?: RequestInit): Promise<unknown> {
  const { antwort, abbrechen } = await fetchMitLimit(url, 15_000, { cache: 'no-store', ...init });
  try {
    const art = artAusStatus(antwort.status);
    if (art) throw new NetzFehler(art);
    return await antwort.json();
  } finally {
    abbrechen();
  }
}

/** Lädt Filme und Serien eines eigenen Xtream-Zugangs. */
async function ladeXtreamVod(q: PlaylistSource): Promise<VodItem[]> {
  const login = q.xtream;
  if (!login) return [];
  const [katRoh, filmRoh, serieRoh] = await Promise.all([
    holeText(vodProxy(vodKategorienUrl(login))).then((t): unknown => JSON.parse(t)).catch(() => []),
    holeText(vodProxy(vodStreamsUrl(login))).then((t): unknown => JSON.parse(t)),
    holeText(vodProxy(serienUrl(login))).then((t): unknown => JSON.parse(t)).catch(() => []),
  ]);
  const kats = new Map(leseKategorien(katRoh).map((k) => [k.id, k.name]));
  const items = [...leseFilme(filmRoh, login, q.id, q.name, (id) => kats.get(id) ?? null), ...leseSerien(serieRoh, q.id, q.name)];
  ablage(speicher.sichereVod(q.id, items));
  return items;
}

async function ladeArchiveVod(suche: string): Promise<VodItem[]> {
  const items = leseArchive(await holeJson(archiveSucheUrl(suche)), 'Internet Archive');
  ablage(speicher.sichereVod(ARCHIVE_QUELLE, items));
  return items;
}

async function ladeMediathekVod(suche: string): Promise<VodItem[]> {
  const { url, koerper } = mediathekAnfrage(suche);
  const roh = await holeJson(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: koerper });
  const items = leseMediathek(roh, 'Mediatheken');
  ablage(speicher.sichereVod(MEDIATHEK_QUELLE, items));
  return items;
}

interface VodQuelle {
  id: string;
  laden: () => Promise<VodItem[]>;
}

function vodQuellen(suche: string): VodQuelle[] {
  const liste: VodQuelle[] = [];
  for (const q of zustand.quellen) if (q.aktiv && q.xtream) liste.push({ id: q.id, laden: () => ladeXtreamVod(q) });
  if (zustand.einstellungen.vodArchive) liste.push({ id: ARCHIVE_QUELLE, laden: () => ladeArchiveVod(suche) });
  if (zustand.einstellungen.vodMediathek) liste.push({ id: MEDIATHEK_QUELLE, laden: () => ladeMediathekVod(suche) });
  return liste;
}

/** Baut die Bibliothek aus allen aktiven VOD-Quellen zusammen. */
export async function ladeBibliothek(o: { force?: boolean; suche?: string } = {}): Promise<void> {
  const lauf = ++vodLauf;
  const quellen = vodQuellen(o.suche?.trim() ?? '');
  if (!quellen.length) {
    setzeVod({ items: [], status: 'leer', fehler: null });
    return;
  }
  // Ohne „force" erst den gespeicherten Stand zeigen, dann im Hintergrund auffrischen.
  if (!o.force && zustand.vod.status === 'leer') {
    const gespeichert = (await Promise.all(quellen.map((q) => speicher.ladeVod(q.id).catch(() => undefined)))).flatMap((x) => x ?? []);
    if (lauf !== vodLauf) return;
    if (gespeichert.length) setzeVod({ items: vereine(gespeichert), status: 'fertig', geladen: null, fehler: null });
  }
  if (zustand.vod.status !== 'fertig') setzeVod({ status: 'laedt', fehler: null });
  const ergebnisse = await Promise.allSettled(quellen.map((q) => q.laden()));
  if (lauf !== vodLauf) return;
  const alle = ergebnisse.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (!alle.length && ergebnisse.every((r) => r.status === 'rejected')) {
    const erste = ergebnisse.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason;
    setzeVod({ status: 'fehler', fehler: erste instanceof NetzFehler ? FEHLERTEXT[erste.art].titel : 'Die Bibliothek ließ sich nicht laden.' });
    return;
  }
  setzeVod({ items: vereine(alle), status: 'fertig', geladen: Date.now(), fehler: null });
}

export function findeVod(id: string): VodItem | null {
  return zustand.vod.items.find((i) => i.id === id) ?? null;
}

/** Lädt die Staffeln/Folgen einer Xtream-Serie nach und merkt sie am Eintrag. */
export async function ladeStaffeln(item: VodItem): Promise<VodStaffel[]> {
  if (item.staffeln) return item.staffeln;
  const q = zustand.quellen.find((x) => x.id === item.quelleId);
  if (!q?.xtream || item.extern?.dienst !== 'xtream-series') return [];
  const roh: unknown = JSON.parse(await holeText(vodProxy(serienInfoUrl(q.xtream, item.extern.url))));
  const staffeln = leseSerienInfo(roh, q.xtream);
  setzeVod({ items: zustand.vod.items.map((i) => (i.id === item.id ? { ...i, staffeln } : i)) });
  return staffeln;
}

/** Ermittelt die abspielbare Adresse eines Films oder einer Folge. */
export async function loeseVodStream(item: VodItem, folge?: VodFolge): Promise<string | null> {
  if (folge) return folge.streamUrl;
  if (item.streamUrl) return item.streamUrl;
  if (item.extern?.dienst === ARCHIVE_QUELLE) {
    try {
      return waehleMp4(await holeJson(archiveMetadatenUrl(item.extern.url)), item.extern.url);
    } catch {
      return null;
    }
  }
  return null;
}

function verschmelzeTmdb(item: VodItem, t: TmdbTreffer): VodItem {
  return {
    ...item,
    tmdbId: item.tmdbId ?? t.tmdbId,
    posterUrl: item.posterUrl ?? t.posterUrl,
    beschreibung: item.beschreibung ?? t.beschreibung,
    jahr: item.jahr ?? t.jahr,
    genre: item.genre.length ? item.genre : t.genre,
  };
}

/** Reichert einen Eintrag über TMDB an (Poster, Beschreibung, Genre). Ohne Schlüssel passiert nichts. */
export async function reichereVodAn(item: VodItem): Promise<void> {
  const key = zustand.einstellungen.tmdbKey.trim();
  if (!key || (item.tmdbId && item.posterUrl && item.beschreibung)) return;
  const schluessel = mergeSchluessel(item);
  let treffer: TmdbTreffer | null = null;
  const stand = await speicher.ladeTmdb(schluessel).catch(() => undefined);
  if (stand) {
    treffer = 'leer' in stand ? null : stand.treffer;
  } else {
    try {
      treffer = leseTmdbTreffer(await holeJson(tmdbSucheUrl(key, item.typ, item.titel, item.jahr)));
    } catch {
      return;
    }
    ablage(speicher.sichereTmdb(schluessel, treffer ? { treffer } : { leer: true }));
  }
  if (!treffer) return;
  setzeVod({ items: zustand.vod.items.map((i) => (i.id === item.id ? verschmelzeTmdb(i, treffer) : i)) });
}

/* ---------- VOD-Fortschritt / Weiterschauen ---------- */

export const vodSchluessel = (item: VodItem, folge?: VodFolge | null): string => (folge ? `${item.id}#${folge.id}` : item.id);

export function vodFortschritt(schluessel: string): VodFortschritt | null {
  return vodVerlaufIndex.get(schluessel)?.fortschritt ?? null;
}

function setzeVodVerlauf(liste: VodVerlaufEintrag[]): void {
  vodVerlaufIndex = new Map(liste.map((v) => [v.schluessel, v]));
  setze({ vodVerlauf: liste });
  ablage(speicher.sichereVodVerlauf(liste));
}

const VOD_VERLAUF_MAX = 40;

/** Merkt die Abspielposition. Ist der Film fast zu Ende, fliegt er aus „Weiterschauen". */
export function merkeVodFortschritt(item: VodItem, folge: VodFolge | null, sekunde: number, dauer: number): void {
  const schluessel = vodSchluessel(item, folge);
  const fertig = dauer > 0 && sekunde / dauer > 0.95;
  const rest = zustand.vodVerlauf.filter((v) => v.schluessel !== schluessel);
  if (fertig) {
    setzeVodVerlauf(rest);
    return;
  }
  const eintrag: VodVerlaufEintrag = {
    schluessel,
    vodId: item.id,
    folgeId: folge?.id ?? null,
    titel: folge ? `${item.titel} – ${folge.titel}` : item.titel,
    posterUrl: item.posterUrl,
    typ: item.typ,
    fortschritt: { sekunde, dauer, zuletzt: Date.now() },
  };
  setzeVodVerlauf([eintrag, ...rest].slice(0, VOD_VERLAUF_MAX));
}

export const leereVodVerlauf = (): void => setzeVodVerlauf([]);
