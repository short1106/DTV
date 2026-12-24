/**
 * Liest Text, der im Bild steht (eingebrannte Untertitel, Einblendungen), per OCR.
 * Lädt Tesseract.js faul vom CDN – kein npm-Bundle. Läuft im Browser des Geräts,
 * ohne Proxy: Bei HLS/MSE ist das Videobild lesbar; ist es das ausnahmsweise nicht
 * (getaintetes Canvas), wird einfach still übersprungen.
 */
const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/+esm';
// Schriften für die häufigsten eingebrannten Untertitel: Chinesisch + Lateinisch.
const SCHRIFTEN = 'chi_sim+chi_tra+eng';

interface TessWorker {
  recognize: (bild: unknown) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<void>;
}
interface TessModul {
  createWorker: (langs: string, oem?: number, opt?: Record<string, unknown>) => Promise<TessWorker>;
}

export class Bildleser {
  private worker: TessWorker | null = null;
  private ladung: Promise<TessWorker> | null = null;
  private zu = false;

  private hol(): Promise<TessWorker> {
    if (this.ladung) return this.ladung;
    this.ladung = (async () => {
      const mod = (await import(/* @vite-ignore */ CDN)) as unknown as TessModul;
      const w = await mod.createWorker(SCHRIFTEN);
      this.worker = w;
      return w;
    })();
    return this.ladung;
  }

  async lies(canvas: HTMLCanvasElement): Promise<string> {
    if (this.zu) return '';
    const w = await this.hol();
    if (this.zu) return '';
    const { data } = await w.recognize(canvas);
    return (data.text || '').replace(/\s+/g, ' ').trim();
  }

  async schliesse(): Promise<void> {
    this.zu = true;
    const w = this.worker;
    this.worker = null;
    this.ladung = null;
    if (w) {
      try {
        await w.terminate();
      } catch {
        /* egal */
      }
    }
  }
}
