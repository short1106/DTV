/// Web Worker: lädt transformers.js erst beim Einschalten vom CDN und hält
/// die Pipelines für Übersetzung (NLLB) und Spracherkennung (Whisper).
/// Läuft im Browser des Nutzers; es werden keine Daten an eigene Server gesendet.

const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/+esm';
const UEBERSETZ_MODELL = 'Xenova/nllb-200-distilled-600M';
const ASR_MODELL = 'Xenova/whisper-base';

type PipelineFn = (eingabe: unknown, optionen?: Record<string, unknown>) => Promise<unknown>;
interface TransformersModul {
  pipeline: (aufgabe: string, modell: string, optionen?: Record<string, unknown>) => Promise<PipelineFn>;
  env: { allowLocalModels: boolean };
}

const ctx = self as unknown as {
  postMessage: (m: unknown) => void;
  addEventListener: (typ: 'message', hoerer: (e: MessageEvent) => void) => void;
};

type Eingang =
  | { typ: 'warmlauf'; modus: 'untertitel' | 'live'; mitUebersetzer: boolean }
  | { typ: 'uebersetze'; id: number; text: string; von: string; nach: string }
  | { typ: 'transkribiere'; id: number; pcm: Float32Array };

let modul: Promise<TransformersModul> | null = null;
let uebersetzer: Promise<PipelineFn> | null = null;
let erkenner: Promise<PipelineFn> | null = null;

function melde(nachricht: unknown): void {
  ctx.postMessage(nachricht);
}

function fortschritt(was: string) {
  return (d: unknown): void => {
    if (typeof d === 'object' && d && 'progress' in d) {
      const p = Number((d as { progress: unknown }).progress);
      if (Number.isFinite(p)) melde({ typ: 'fortschritt', was, prozent: Math.round(p) });
    }
  };
}

async function ladeModul(): Promise<TransformersModul> {
  const url = CDN;
  const m = (await import(/* @vite-ignore */ url)) as unknown as TransformersModul;
  m.env.allowLocalModels = false;
  return m;
}

function holeModul(): Promise<TransformersModul> {
  return (modul ??= ladeModul());
}

function holeUebersetzer(): Promise<PipelineFn> {
  // dtype q8 = quantisiert: ~4× weniger Speicher, sonst scheitert die Array-Buffer-Allokation.
  return (uebersetzer ??= holeModul().then((m) => m.pipeline('translation', UEBERSETZ_MODELL, { dtype: 'q8', device: 'wasm', progress_callback: fortschritt('Übersetzung') })));
}

function holeErkenner(): Promise<PipelineFn> {
  return (erkenner ??= holeModul().then((m) => m.pipeline('automatic-speech-recognition', ASR_MODELL, { dtype: 'q8', device: 'wasm', progress_callback: fortschritt('Spracherkennung') })));
}

function textAusUebersetzung(roh: unknown): string {
  if (Array.isArray(roh) && roh[0] && typeof roh[0] === 'object' && 'translation_text' in roh[0]) {
    const t = (roh[0] as { translation_text: unknown }).translation_text;
    return typeof t === 'string' ? t : '';
  }
  return '';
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
        if (d.modus === 'live') await holeErkenner();
        if (d.mitUebersetzer) await holeUebersetzer();
        melde({ typ: 'bereit', modus: d.modus });
        return;
      }
      if (d.typ === 'uebersetze') {
        const pipe = await holeUebersetzer();
        const text = textAusUebersetzung(await pipe(d.text, { src_lang: d.von, tgt_lang: d.nach }));
        melde({ typ: 'ergebnis', id: d.id, text });
        return;
      }
      if (d.typ === 'transkribiere') {
        const pipe = await holeErkenner();
        // task:'translate' liefert immer Englisch – ein verlässlicher Pivot für jede Zielsprache.
        const text = textAusAsr(await pipe(d.pcm, { task: 'translate', chunk_length_s: 30, return_timestamps: false }));
        melde({ typ: 'ergebnis', id: d.id, text });
      }
    } catch (fehler) {
      const id = 'id' in d ? d.id : undefined;
      melde({ typ: 'fehler', id, text: fehler instanceof Error ? fehler.message : 'Übersetzer-Fehler' });
    }
  })();
});
