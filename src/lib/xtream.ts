import { hash } from './url';

/**
 * Xtream Codes: ein Login (Host, Benutzer, Passwort) für den eigenen Abo-Zugang.
 * Die App baut daraus eine ganz normale M3U-Quelle. Es werden nur selbst eingegebene,
 * eigene Zugangsdaten verarbeitet – kein Sammeln oder Prüfen fremder Codes.
 */
export interface XtreamLogin {
  host: string;
  username: string;
  password: string;
}

export interface XtreamKonto {
  /** aktiv, abgelaufen, gesperrt … */
  status: string | null;
  /** Ablauf als Zeitstempel (ms) oder null = unbegrenzt */
  ablauf: number | null;
  maxVerbindungen: number | null;
  aktiveVerbindungen: number | null;
}

/** Normalisiert die Host-Eingabe zu einer Basis-Adresse ohne abschließenden Schrägstrich. */
export function normalisiereHost(roh: string): string | null {
  const text = roh.trim();
  if (!text) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
    if (!/^https?:$/.test(u.protocol)) return null;
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

/** M3U-Adresse für den eigenen Xtream-Zugang (get.php). */
export function m3uUrl({ host, username, password }: XtreamLogin): string {
  const basis = normalisiereHost(host) ?? host;
  const p = new URLSearchParams({ username, password, type: 'm3u_plus', output: 'ts' });
  return `${basis}/get.php?${p.toString()}`;
}

export function playerApiUrl({ host, username, password }: XtreamLogin, aktion?: string): string {
  const basis = normalisiereHost(host) ?? host;
  const p = new URLSearchParams({ username, password });
  if (aktion) p.set('action', aktion);
  return `${basis}/player_api.php?${p.toString()}`;
}

/** Eindeutige, stabile Kennung eines Zugangs – ohne das Passwort im Klartext zu speichern. */
export function xtreamId(login: XtreamLogin): string {
  const basis = normalisiereHost(login.host) ?? login.host;
  return hash(`${basis}|${login.username}|${hash(login.password)}`);
}

/** Liest die Kontoinfos aus einer player_api-Antwort. */
export function leseKonto(roh: unknown): XtreamKonto | null {
  if (typeof roh !== 'object' || !roh || !('user_info' in roh)) return null;
  const info = (roh as { user_info: Record<string, unknown> }).user_info;
  const auth = info.auth;
  if (auth === 0 || auth === '0') return null;
  const zahl = (w: unknown): number | null => {
    const n = Number(w);
    return Number.isFinite(n) ? n : null;
  };
  const ablaufRoh = zahl(info.exp_date);
  return {
    status: typeof info.status === 'string' ? info.status : null,
    ablauf: ablaufRoh ? ablaufRoh * 1000 : null,
    maxVerbindungen: zahl(info.max_connections),
    aktiveVerbindungen: zahl(info.active_cons),
  };
}

export function kontoProblem(konto: XtreamKonto): string | null {
  if (konto.status && /expired|banned|disabled/i.test(konto.status)) return 'Dieser Zugang ist abgelaufen oder gesperrt.';
  if (konto.ablauf !== null && konto.ablauf < Date.now()) return 'Dieser Zugang ist abgelaufen.';
  return null;
}

/** Verbleibende Tage bis zum Ablauf, oder null bei unbegrenzt. */
export function resttage(konto: XtreamKonto, jetzt = Date.now()): number | null {
  if (konto.ablauf === null) return null;
  return Math.max(0, Math.ceil((konto.ablauf - jetzt) / 86_400_000));
}
