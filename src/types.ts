export type SenderStatus = 'ok' | 'tot' | 'geoblockt' | 'unbekannt';
export type Badge = 'abo' | 'geo' | 'youtube' | 'twitch';

export interface PlaylistSource {
  id: string;
  name: string;
  /** null bei lokal importierten Dateien */
  url: string | null;
  dateiName: string | null;
  aktiv: boolean;
  zuletztGeladen: number | null;
  /** Aus der mitgelieferten Vorschlagsliste */
  vorschlag: boolean;
  senderAnzahl: number;
  /** Eigener Xtream-Zugang: Login-Daten (Passwort bleibt lokal) und Ablauf */
  xtream?: {
    host: string;
    username: string;
    password: string;
    ablauf: number | null;
    status: string | null;
    maxVerbindungen: number | null;
  };
}

export interface Channel {
  id: string;
  name: string;
  url: string;
  logo: string | null;
  group: string;
  tvgId: string | null;
  quelleId: string;
  status: SenderStatus;
  zuletztGeprueft: number | null;
  badges: Badge[];
  nummer: string | null;
  land: string | null;
}

export interface FavoritEintrag {
  sender: Channel;
  hinzugefuegt: number;
}

export interface VerlaufEintrag {
  sender: Channel;
  zuletztGesehen: number;
}

export type Qualitaet = 'auto' | '1080' | '720' | '480';
export type TvModus = 'auto' | 'an' | 'aus';
export type Sichtbarkeit = 'unsichtbar' | 'online' | 'alles';

export interface Settings {
  proxyAktiv: boolean;
  proxyUrl: string;
  epgUrl: string;
  tvModus: TvModus;
  autoplay: boolean;
  /** Stummes Livebild auf der Startseite */
  liveVorschau: boolean;
  bevorzugteQualitaet: Qualitaet;
  toteAusblenden: boolean;
  autoPruefung: boolean;
  sichtbarkeit: Sichtbarkeit;
  hinweisGelesen: boolean;
  onboardingFertig: boolean;
  /** TMDB-API-Schlüssel für Metadaten (optional). */
  tmdbKey: string;
  /** Internet Archive als VOD-Quelle einbeziehen. */
  vodArchive: boolean;
  /** Öffentlich-rechtliche Mediatheken als VOD-Quelle einbeziehen. */
  vodMediathek: boolean;
  /** Zielsprache des Auto-Übersetzers (Sprachcode, z. B. „de"). */
  uebersetzerSprache: string;
  /** Zuletzt gewählter Übersetzer-Modus. */
  uebersetzerModus: UebersetzerModus;
  /** Versatz in Sekunden: Ton wird so viel später ausgegeben, damit die Live-Übersetzung dazu passt (0 = aus). */
  uebersetzerVersatz: number;
}

export type UebersetzerModus = 'aus' | 'untertitel' | 'live';

export interface Pruefergebnis {
  status: SenderStatus;
  geprueft: number;
}

export interface Programm {
  start: number;
  ende: number;
  titel: string;
}

/* ---------- VOD-Bibliothek ---------- */

export type VodTyp = 'film' | 'serie';

/** Abspielfortschritt eines Films oder einer Folge. */
export interface VodFortschritt {
  /** Zuletzt gesehene Position in Sekunden. */
  sekunde: number;
  /** Gesamtdauer in Sekunden (0 = unbekannt). */
  dauer: number;
  /** Zeitstempel (ms) des letzten Sehens. */
  zuletzt: number;
}

export interface VodFolge {
  id: string;
  /** Folgennummer innerhalb der Staffel. */
  nummer: number;
  titel: string;
  streamUrl: string;
  /** Laufzeit in Minuten oder null. */
  laufzeit: number | null;
  beschreibung: string | null;
  standbild: string | null;
}

export interface VodStaffel {
  nummer: number;
  folgen: VodFolge[];
}

/** Externe Verknüpfung (Pluto TV, Joyn … „öffnet extern"). */
export interface VodExtern {
  dienst: string;
  url: string;
}

export interface VodItem {
  id: string;
  titel: string;
  originalTitel: string | null;
  jahr: number | null;
  typ: VodTyp;
  genre: string[];
  beschreibung: string | null;
  posterUrl: string | null;
  /** Laufzeit in Minuten oder null. */
  laufzeit: number | null;
  quelleId: string;
  quelleName: string;
  /** Priorität der Quelle für das Zusammenführen (höher gewinnt). */
  prioritaet: number;
  /** Direkte Stream-Adresse eines Films; null bei Serien und externen Verweisen. */
  streamUrl: string | null;
  tmdbId: number | null;
  staffeln?: VodStaffel[];
  extern?: VodExtern;
  zuletztGesehen: number | null;
}

/** Ein angefangener Film oder eine angefangene Folge – für die „Weiterschauen"-Reihe. */
export interface VodVerlaufEintrag {
  /** Film: vodId. Folge: `${vodId}#${folgeId}`. */
  schluessel: string;
  vodId: string;
  folgeId: string | null;
  titel: string;
  posterUrl: string | null;
  typ: VodTyp;
  fortschritt: VodFortschritt;
}
