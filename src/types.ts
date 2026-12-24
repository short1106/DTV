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
}

export interface Pruefergebnis {
  status: SenderStatus;
  geprueft: number;
}

export interface Programm {
  start: number;
  ende: number;
  titel: string;
}
