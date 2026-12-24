/** Zielsprachen für den Auto-Übersetzer. nllb = Code für das Übersetzungsmodell, whisper = Code für die Spracherkennung. */
export interface Sprache {
  code: string;
  name: string;
  nllb: string;
  whisper: string;
}

export const DEUTSCH: Sprache = { code: 'de', name: 'Deutsch', nllb: 'deu_Latn', whisper: 'german' };

export const SPRACHEN: readonly Sprache[] = [
  DEUTSCH,
  { code: 'en', name: 'Englisch', nllb: 'eng_Latn', whisper: 'english' },
  { code: 'tr', name: 'Türkisch', nllb: 'tur_Latn', whisper: 'turkish' },
  { code: 'ar', name: 'Arabisch', nllb: 'arb_Arab', whisper: 'arabic' },
  { code: 'fr', name: 'Französisch', nllb: 'fra_Latn', whisper: 'french' },
  { code: 'es', name: 'Spanisch', nllb: 'spa_Latn', whisper: 'spanish' },
  { code: 'it', name: 'Italienisch', nllb: 'ita_Latn', whisper: 'italian' },
  { code: 'ru', name: 'Russisch', nllb: 'rus_Cyrl', whisper: 'russian' },
  { code: 'pl', name: 'Polnisch', nllb: 'pol_Latn', whisper: 'polish' },
  { code: 'nl', name: 'Niederländisch', nllb: 'nld_Latn', whisper: 'dutch' },
  { code: 'pt', name: 'Portugiesisch', nllb: 'por_Latn', whisper: 'portuguese' },
  { code: 'uk', name: 'Ukrainisch', nllb: 'ukr_Cyrl', whisper: 'ukrainian' },
  { code: 'fa', name: 'Persisch', nllb: 'pes_Arab', whisper: 'persian' },
  { code: 'ro', name: 'Rumänisch', nllb: 'ron_Latn', whisper: 'romanian' },
];

export function spracheVon(code: string): Sprache {
  return SPRACHEN.find((s) => s.code === code) ?? DEUTSCH;
}

/** NLLB-Code zur deutschen/englischen Sprachkennung (für die erkannte Quellsprache). */
export function nllbVon(whisperSprache: string): string {
  return SPRACHEN.find((s) => s.whisper === whisperSprache)?.nllb ?? 'eng_Latn';
}
