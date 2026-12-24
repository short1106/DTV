/// Web Worker: lädt transformers.js erst beim Einschalten vom CDN und hält die
/// Whisper-Pipeline für die Live-Spracherkennung. Die Textübersetzung läuft NICHT
/// hier, sondern kostenlos online (siehe online.ts). Läuft im Browser des Nutzers.

const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/+esm';
// tiny statt base: viel weniger Speicher, damit es auch auf schwachen Geräten (Fire TV) nicht abstürzt.
const ASR_MODELL = 'Xenova/whisper-tiny';

type PipelineFn = (eingabe: unknown, optionen?: Record<string, unknown>) => Promise<unknown>;
interface TransformersModul {
  pipeline: (aufgabe: string, modell: string, optionen?: Record<string, unknown>) => Promise<PipelineFn>;
  env: { allowLocalModels: boolean; backends?: { onnx?: { wasm?: { numThreads?: number; proxy?: boolean } } } };
}

const ctx = self as unknown as {
  postMessage: (m: unknown) => void;
  addEventListener: (typ: 'message', hoerer: (e: MessageEvent) => void) => void;
};

type Eingang = { typ: 'warmlauf' } | { typ: 'transkribiere'; id: number; pcm: Float32Array };

let modul: Promise<TransformersModul> | null = null;
let erkenner: Promise<PipelineFn> | null = null;

function melde(nachricht: unknown): void {
  ctx.postMessage(nachricht);
}

function fortschritt(d: unknown): void {
  if (typeof d === 'object' && d && 'progress' in d) {
    const p = Number((d as { progress: unknown }).progress);
    if (Number.isFinite(p)) melde({ typ: 'fortschritt', was: 'Spracherkennung', prozent: Math.round(p) });
  }
}

async function ladeModul(): Promise<TransformersModul> {
  const url = CDN;
  const m = (await import(/* @vite-ignore */ url)) as unknown as TransformersModul;
  m.env.allowLocalModels = false;
  // Ein Thread, kein Shared-Memory: läuft stabiler auf alten WebViews (Fire TV) und stürzt seltener ab.
  const w = m.env.backends?.onnx?.wasm;
  if (w) {
    w.numThreads = 1;
    w.proxy = false;
  }
  return m;
}

function holeErkenner(): Promise<PipelineFn> {
  // dtype q8 = quantisiert: deutlich weniger Speicher, damit es auch auf schwachen Geräten lädt.
  return (erkenner ??= (modul ??= ladeModul()).then((m) => m.pipeline('automatic-speech-recognition', ASR_MODELL, { dtype: 'q8', device: 'wasm', progress_callback: fortschritt })));
}

function textAusAsr(roh: unknown): string {
  if (typeof roh === 'object' && roh && 'text' in roh) {
    const t = (roh as { text: unknown }).text;
    return typeof t === 'string' ? t.trim() : '';
  }
  return '';
}

ctx.addEventListener('message', (e: MessageEvent) => {
  const d = e.data as Eingang;
  void (async () => {
    try {
      if (d.typ === 'warmlauf') {
        await holeErkenner();
        melde({ typ: 'bereit' });
        return;
      }
      const pipe = await holeErkenner();
      // task:'translate' liefert immer Englisch – das übersetzt online.ts dann in die Zielsprache.
      const text = textAusAsr(await pipe(d.pcm, { task: 'translate', chunk_length_s: 30, return_timestamps: false }));
      melde({ typ: 'ergebnis', id: d.id, text });
    } catch (fehler) {
      const id = 'id' in d ? d.id : undefined;
      melde({ typ: 'fehler', id, text: fehler instanceof Error ? fehler.message : 'Spracherkennung-Fehler' });
    }
  })();
});
