import type { Channel, PlaylistSource } from '../types';

const AUDIO_EXT = /\.(mp3|aac|aacp|ogg|oga|opus|pls)(\?|#|$)/i;
const RADIO_WORT = /\b(radio|webradio|hitradio|ukw)\b/i;
const RADIO_HOST = /radio-browser\.info/i;

/** IDs der Quellen, die Radiosender liefern (radio-browser.info oder „Radio" im Namen). */
export function radioQuellenIds(quellen: readonly PlaylistSource[]): Set<string> {
  const ids = new Set<string>();
  for (const q of quellen) {
    if (RADIO_HOST.test(q.url ?? '') || /\bradio\b/i.test(q.name)) ids.add(q.id);
  }
  return ids;
}

/** Ist dieser Sender ein Radiosender? Primär über die Quelle, sonst über Endung oder Name. */
export function istRadio(sender: Channel, radioQuellen: ReadonlySet<string>): boolean {
  if (radioQuellen.has(sender.quelleId)) return true;
  if (AUDIO_EXT.test(sender.url)) return true;
  return RADIO_WORT.test(`${sender.name} ${sender.group}`);
}

export function nurRadio(sender: readonly Channel[], radioQuellen: ReadonlySet<string>): Channel[] {
  return sender.filter((s) => istRadio(s, radioQuellen));
}

export function ohneRadio(sender: readonly Channel[], radioQuellen: ReadonlySet<string>): Channel[] {
  return sender.filter((s) => !istRadio(s, radioQuellen));
}
