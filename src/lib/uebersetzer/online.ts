/**
 * Kostenlose Textübersetzung ohne API-Schlüssel über den öffentlichen
 * Google-„gtx"-Endpunkt (erkennt die Quellsprache automatisch). Läuft im
 * Browser des Nutzers; es wird nur der zu übersetzende Text gesendet.
 */

const GTX = 'https://translate.googleapis.com/translate_a/single';

/** Zieht die zusammengesetzte Übersetzung aus der verschachtelten gtx-Antwort. */
export function parseGtx(roh: unknown): string {
  if (!Array.isArray(roh) || !Array.isArray(roh[0])) return '';
  return roh[0]
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('')
    .trim();
}

export async function uebersetzeOnline(text: string, ziel: string, quelle = 'auto'): Promise<string> {
  const sauber = text.trim();
  if (!sauber) return '';
  const url = `${GTX}?client=gtx&sl=${encodeURIComponent(quelle)}&tl=${encodeURIComponent(ziel)}&dt=t&q=${encodeURIComponent(sauber)}`;
  const antwort = await fetch(url);
  if (!antwort.ok) throw new Error(`Übersetzung fehlgeschlagen (${antwort.status})`);
  const text2 = parseGtx(await antwort.json());
  return text2 || sauber;
}
