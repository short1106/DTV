/**
 * Server-Übersetzung: schickt ein Tonfenster (16-kHz-Mono-PCM) an den eigenen
 * Cloudflare-Worker (/uebersetze), der es per Workers AI erkennt und übersetzt.
 * Für schwache Geräte (Fire TV), die die Erkennung nicht selbst stemmen.
 */

/** Float32-PCM (16 kHz, mono) in eine 16-bit-WAV-Datei packen. */
function pcmZuWav(pcm: Float32Array, rate = 16_000): Uint8Array {
  const n = pcm.length;
  const puffer = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(puffer);
  const str = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  dv.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); // PCM
  dv.setUint16(22, 1, true); // mono
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  str(36, 'data');
  dv.setUint32(40, n * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i] ?? 0));
    dv.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    o += 2;
  }
  return new Uint8Array(puffer);
}

function base64Von(bytes: Uint8Array): string {
  let bin = '';
  const schritt = 0x8000;
  for (let i = 0; i < bytes.length; i += schritt) {
    bin += String.fromCharCode(...bytes.subarray(i, i + schritt));
  }
  return btoa(bin);
}

export async function uebersetzeTonServer(basis: string, pcm16k: Float32Array, ziel: string): Promise<string> {
  const audio = base64Von(pcmZuWav(pcm16k, 16_000));
  const res = await fetch(basis.replace(/\/$/, '') + '/uebersetze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio, ziel }),
  });
  if (!res.ok) return '';
  const j = (await res.json()) as { text?: string };
  return (j.text ?? '').trim();
}
