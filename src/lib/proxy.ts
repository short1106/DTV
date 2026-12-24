// Client-Seite des Stream-Proxys. Muss bei der Ziel-Kodierung exakt mit
// worker/src/rewrite.ts übereinstimmen (durch einen Test abgesichert).

/** URL -> base64url ohne Polsterung. */
export function kodiereZiel(url: string): string {
  const bytes = new TextEncoder().encode(url);
  let roh = '';
  for (const b of bytes) roh += String.fromCharCode(b);
  return btoa(roh).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Baut die Proxy-Adresse `${basis}/p?u=<kodiert>`. Ohne Basis die Originaladresse. */
export function proxyZiel(basis: string | null, url: string): string {
  if (!basis) return url;
  return `${basis.replace(/\/+$/, '')}/p?u=${kodiereZiel(url)}`;
}

/** Prüft, ob unter der Basis-URL ein Dulidan-Stream-Proxy antwortet. */
export async function testeProxy(basis: string): Promise<{ ok: boolean; meldung: string }> {
  const ziel = `${basis.replace(/\/+$/, '')}/p`;
  const steuerung = new AbortController();
  const uhr = setTimeout(() => steuerung.abort(), 8000);
  try {
    const antwort = await fetch(ziel, { cache: 'no-store', signal: steuerung.signal });
    const roh: unknown = await antwort.json();
    const ursache = typeof roh === 'object' && roh && 'ursache' in roh ? (roh as { ursache: unknown }).ursache : null;
    if (ursache === 'kein_ziel') return { ok: true, meldung: 'Proxy erreichbar und bereit.' };
    return { ok: false, meldung: 'Unter der Adresse antwortet kein Dulidan-Proxy.' };
  } catch {
    return { ok: false, meldung: 'Proxy nicht erreichbar. Adresse und Deployment prüfen.' };
  } finally {
    clearTimeout(uhr);
  }
}

/** Erkennt ablaufende Token-Adressen (Xtream u. Ä.) und ob sie bereits abgelaufen sind. */
export function tokenInfo(url: string): { hatToken: boolean; abgelaufen: boolean } {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { hatToken: false, abgelaufen: false };
  }
  const hatToken = u.searchParams.has('token') || u.searchParams.has('exp') || /[?&](token|exp)=/.test(url);
  const exp = Number(u.searchParams.get('exp'));
  // exp ist üblicherweise ein Unix-Zeitstempel in Sekunden.
  const abgelaufen = Number.isFinite(exp) && exp > 1_000_000_000 && exp * 1000 < Date.now();
  return { hatToken, abgelaufen };
}
