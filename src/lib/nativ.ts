import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';

export const istNativ = Capacitor.isNativePlatform();

/** Nativer HTTP-Weg der APK. Er kennt keine CORS-Sperren. */
export async function nativHoleText(url: string, timeoutMs: number): Promise<{ status: number; text: string }> {
  const antwort = await CapacitorHttp.get({ url, responseType: 'text', connectTimeout: timeoutMs, readTimeout: timeoutMs });
  const daten: unknown = antwort.data;
  return { status: antwort.status, text: typeof daten === 'string' ? daten : JSON.stringify(daten) };
}

export async function nativHoleBytes(url: string, timeoutMs: number): Promise<{ status: number; bytes: Uint8Array<ArrayBuffer> }> {
  const antwort = await CapacitorHttp.get({
    url,
    responseType: 'arraybuffer',
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
  });
  const base64 = String(antwort.data);
  return { status: antwort.status, bytes: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) };
}

export async function nativKopf(url: string, timeoutMs: number): Promise<number> {
  const antwort = await CapacitorHttp.request({ method: 'HEAD', url, connectTimeout: timeoutMs, readTimeout: timeoutMs });
  return antwort.status;
}

/** Eigenes Plugin (android/…/SichererSpeicherPlugin.java): Werte liegen mit einem Schlüssel aus dem Android Keystore verschlüsselt. */
interface SichererSpeicher {
  lesen(o: { name: string }): Promise<{ wert: string | null }>;
  schreiben(o: { name: string; wert: string }): Promise<void>;
  loeschen(o: { name: string }): Promise<void>;
}

export const sichererSpeicher = registerPlugin<SichererSpeicher>('SichererSpeicher');

/** Eigenes Plugin (AppUpdatePlugin.java): lädt die neue APK und öffnet den Android-Installer. */
interface AppUpdate {
  installiere(o: { url: string }): Promise<{ ergebnis: 'gestartet' | 'erlaubnisFehlt' }>;
  addListener(ereignis: 'fortschritt', fn: (d: { prozent: number }) => void): Promise<{ remove: () => Promise<void> }>;
}

export const appUpdate = registerPlugin<AppUpdate>('AppUpdate');
