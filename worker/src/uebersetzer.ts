// Server-Übersetzung über Cloudflare Workers AI.
// POST /uebersetze  { audio: <base64 WAV/webm>, ziel: "de" }  ->  { text: "…" }
// 1) Whisper erkennt den gesprochenen Ton und übersetzt ihn ins Englische (Pivot).
// 2) m2m100 übersetzt Englisch -> Zielsprache.
// Speichert nichts, loggt nichts. Läuft im kostenlosen Workers-AI-Tageskontingent.

export interface Env {
  AI: Ai;
}

function corsKopf(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,HEAD,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Range,Content-Type',
    'Cache-Control': 'no-store',
    ...extra,
  };
}

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: corsKopf({ 'Content-Type': 'application/json; charset=utf-8' }),
  });
}

// m2m100 erwartet englische Sprachnamen, keine Kürzel.
const SPRACHNAME: Record<string, string> = {
  de: 'german',
  en: 'english',
  tr: 'turkish',
  ar: 'arabic',
  fr: 'french',
  es: 'spanish',
  it: 'italian',
  ru: 'russian',
  pl: 'polish',
  nl: 'dutch',
  pt: 'portuguese',
  uk: 'ukrainian',
  fa: 'persian',
  ro: 'romanian',
};

export async function uebersetzeTon(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: true, ursache: 'methode' }, 405);

  let koerper: { audio?: unknown; ziel?: unknown };
  try {
    koerper = (await request.json()) as typeof koerper;
  } catch {
    return json({ error: true, ursache: 'json' }, 400);
  }

  const audio = typeof koerper.audio === 'string' ? koerper.audio : '';
  const ziel = (typeof koerper.ziel === 'string' ? koerper.ziel : 'de').slice(0, 5).toLowerCase();
  if (!audio) return json({ error: true, ursache: 'kein_audio' }, 400);

  try {
    // 1) Spracherkennung + Übersetzung ins Englische.
    const stt = (await env.AI.run('@cf/openai/whisper-large-v3-turbo', {
      audio,
      task: 'translate',
    })) as { text?: string };
    const englisch = (stt.text ?? '').trim();
    if (!englisch) return json({ text: '' });
    if (ziel === 'en') return json({ text: englisch });

    // 2) Englisch -> Zielsprache.
    const zielName = SPRACHNAME[ziel] ?? 'german';
    const mt = (await env.AI.run('@cf/meta/m2m100-1.2b', {
      text: englisch,
      source_lang: 'english',
      target_lang: zielName,
    })) as { translated_text?: string };

    return json({ text: (mt.translated_text ?? englisch).trim() });
  } catch (e) {
    return json({ error: true, ursache: 'ki_fehler', detail: e instanceof Error ? e.message : 'unbekannt' }, 502);
  }
}
