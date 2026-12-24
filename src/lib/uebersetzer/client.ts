type FortschrittFn = (prozent: number) => void;

interface Wartend {
  ok: (text: string) => void;
  fehler: (e: Error) => void;
}

/** Steuert den Whisper-Worker für die Live-Spracherkennung (Ton → englischer Text). */
export class Erkenner {
  private worker: Worker;
  private naechste = 1;
  private warten = new Map<number, Wartend>();
  private warmlauf: Wartend | null = null;
  private fortschrittFn: FortschrittFn | null = null;

  constructor() {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.addEventListener('message', (e: MessageEvent) => this.empfange(e.data));
    // Harter WASM-Absturz (z. B. zu wenig Speicher): den Worker-Fehler sauber weiterreichen.
    this.worker.addEventListener('error', (e: ErrorEvent) => {
      e.preventDefault();
      this.absturz();
    });
  }

  private absturz(): void {
    const e = new Error('abgestuerzt');
    for (const w of this.warten.values()) w.fehler(e);
    this.warten.clear();
    this.warmlauf?.fehler(e);
    this.warmlauf = null;
  }

  beiFortschritt(fn: FortschrittFn): void {
    this.fortschrittFn = fn;
  }

  vorladen(): Promise<void> {
    return new Promise((ok, fehler) => {
      this.warmlauf = { ok: () => ok(), fehler };
      this.worker.postMessage({ typ: 'warmlauf' });
    });
  }

  transkribiere(pcm: Float32Array): Promise<string> {
    const id = this.naechste++;
    return new Promise((ok, fehler) => {
      this.warten.set(id, { ok, fehler });
      this.worker.postMessage({ typ: 'transkribiere', id, pcm }, [pcm.buffer]);
    });
  }

  schliesse(): void {
    for (const w of this.warten.values()) w.fehler(new Error('Übersetzer beendet'));
    this.warten.clear();
    this.warmlauf?.fehler(new Error('Übersetzer beendet'));
    this.warmlauf = null;
    this.worker.terminate();
  }

  private empfange(roh: unknown): void {
    if (typeof roh !== 'object' || !roh || !('typ' in roh)) return;
    const d = roh as { typ: string; id?: number; text?: string; prozent?: number };
    if (d.typ === 'fortschritt') {
      this.fortschrittFn?.(d.prozent ?? 0);
    } else if (d.typ === 'bereit') {
      this.warmlauf?.ok('');
      this.warmlauf = null;
    } else if (d.typ === 'ergebnis' && d.id !== undefined) {
      this.warten.get(d.id)?.ok(d.text ?? '');
      this.warten.delete(d.id);
    } else if (d.typ === 'fehler') {
      const e = new Error(d.text ?? 'Spracherkennung-Fehler');
      if (d.id !== undefined) {
        this.warten.get(d.id)?.fehler(e);
        this.warten.delete(d.id);
      } else {
        this.warmlauf?.fehler(e);
        this.warmlauf = null;
      }
    }
  }
}
