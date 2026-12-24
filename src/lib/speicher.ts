import { createStore, del, get, set } from 'idb-keyval';
import type { Channel, FavoritEintrag, PlaylistSource, Pruefergebnis, Settings, VerlaufEintrag, VodItem, VodVerlaufEintrag } from '../types';
import type { EpgStand } from './epg';
import type { TmdbTreffer } from './vod/tmdb';

const quellen = createStore('dulidan-quellen', 'quellen');
const sender = createStore('dulidan-sender', 'sender');
const pruefungen = createStore('dulidan-pruefungen', 'pruefungen');
const favoriten = createStore('dulidan-favoriten', 'favoriten');
const verlauf = createStore('dulidan-verlauf', 'verlauf');
const epg = createStore('dulidan-epg', 'epg');
const vodListen = createStore('dulidan-vod', 'vod');
const vodVerlauf = createStore('dulidan-vod-verlauf', 'vod-verlauf');
const tmdb = createStore('dulidan-tmdb', 'tmdb');
const ALLE = 'alle';

/** Gespeicherter TMDB-Treffer, oder „leer" wenn es keinen Treffer gab. */
export type TmdbStand = { treffer: TmdbTreffer } | { leer: true };

export const speicher = {
  ladeQuellen: () => get<PlaylistSource[]>(ALLE, quellen),
  sichereQuellen: (w: PlaylistSource[]) => set(ALLE, w, quellen),
  ladeSender: (quelleId: string) => get<Channel[]>(quelleId, sender),
  sichereSender: (quelleId: string, w: Channel[]) => set(quelleId, w, sender),
  loescheSender: (quelleId: string) => del(quelleId, sender),
  ladePruefungen: () => get<Map<string, Pruefergebnis>>(ALLE, pruefungen),
  sicherePruefungen: (w: Map<string, Pruefergebnis>) => set(ALLE, w, pruefungen),
  ladeFavoriten: () => get<FavoritEintrag[]>(ALLE, favoriten),
  sichereFavoriten: (w: FavoritEintrag[]) => set(ALLE, w, favoriten),
  ladeVerlauf: () => get<VerlaufEintrag[]>(ALLE, verlauf),
  sichereVerlauf: (w: VerlaufEintrag[]) => set(ALLE, w, verlauf),
  ladeEpg: () => get<EpgStand>(ALLE, epg),
  sichereEpg: (w: EpgStand) => set(ALLE, w, epg),
  loescheEpg: () => del(ALLE, epg),
  ladeVod: (quelleId: string) => get<VodItem[]>(quelleId, vodListen),
  sichereVod: (quelleId: string, w: VodItem[]) => set(quelleId, w, vodListen),
  loescheVod: (quelleId: string) => del(quelleId, vodListen),
  ladeVodVerlauf: () => get<VodVerlaufEintrag[]>(ALLE, vodVerlauf),
  sichereVodVerlauf: (w: VodVerlaufEintrag[]) => set(ALLE, w, vodVerlauf),
  ladeTmdb: (schluessel: string) => get<TmdbStand>(schluessel, tmdb),
  sichereTmdb: (schluessel: string, w: TmdbStand) => set(schluessel, w, tmdb),
};

const EINSTELLUNGEN = 'dulidan-tv:einstellungen';

export const STANDARD: Settings = {
  proxyAktiv: false,
  proxyUrl: '',
  epgUrl: '',
  tvModus: 'auto',
  autoplay: true,
  liveVorschau: true,
  bevorzugteQualitaet: 'auto',
  toteAusblenden: true,
  autoPruefung: true,
  sichtbarkeit: 'online',
  hinweisGelesen: false,
  onboardingFertig: false,
  tmdbKey: '',
  vodArchive: false,
  vodMediathek: false,
  uebersetzerSprache: 'de',
  uebersetzerModus: 'aus',
  uebersetzerVersatz: 0,
};

export function ladeEinstellungen(): Settings {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(EINSTELLUNGEN) ?? '{}');
    const zusammen = { ...STANDARD, ...(typeof roh === 'object' ? roh : null) } as Settings & { uebersetzerModus: string };
    // Alte Modi ('untertitel'/'live') auf den neuen Ein-Schalter abbilden.
    if (zusammen.uebersetzerModus !== 'aus' && zusammen.uebersetzerModus !== 'an') zusammen.uebersetzerModus = 'an';
    return zusammen;
  } catch {
    return STANDARD;
  }
}

export function sichereEinstellungen(w: Settings): void {
  try {
    localStorage.setItem(EINSTELLUNGEN, JSON.stringify(w));
  } catch {
    // Privater Modus ohne Speicher: Einstellungen gelten dann nur bis zum Schließen.
  }
}
