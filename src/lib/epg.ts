import type { Programm } from '../types';
import { istNativ, nativHoleBytes } from './nativ';
import { artAusStatus, fetchMitLimit, NetzFehler, unterscheideFehler } from './netz';

export interface EpgStand {
  url: string;
  geladen: number;
  programme: Map<string, Programm[]>;
}

const STUNDE = 3_600_000;

/** „DasErste.de@SD" und „daserste.de" meinen denselben Sender. */
export const epgSchluessel = (tvgId: string): string => tvgId.replace(/@.*$/, '').trim().toLowerCase();

/** XMLTV-Zeit wie „20260131201500 +0100" */
export function xmltvZeit(text: string): number | null {
  const t = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*(?:([+-])(\d\d)(\d\d))?/.exec(text);
  if (!t) return null;
  const n = (i: number): number => Number(t[i] ?? 0);
  const utc = Date.UTC(n(1), n(2) - 1, n(3), n(4), n(5), n(6));
  const versatz = (n(8) * 60 + n(9)) * 60_000 * (t[7] === '-' ? -1 : 1);
  return utc - versatz;
}

const ENTITAETEN: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function entschluessele(text: string): string {
  return text
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (ganz, hex?: string, dez?: string, name?: string) => {
      if (name) return ENTITAETEN[name.toLowerCase()] ?? ganz;
      const code = hex ? parseInt(hex, 16) : Number(dez);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ganz;
    })
    .trim();
}

/** Liest XMLTV stückweise, damit auch 100-MB-Dateien nicht komplett in den Speicher müssen. */
export class XmltvLeser {
  readonly programme = new Map<string, Programm[]>();
  private rest = '';

  constructor(
    private readonly gesucht: ReadonlySet<string>,
    private readonly jetzt: number,
  ) {}

  fuettere(stueck: string): void {
    this.rest += stueck;
    const ende = this.rest.lastIndexOf('</programme>');
    if (ende < 0) {
      // Kopf mit Senderliste überspringen, angefangenes <programme> behalten
      const start = this.rest.indexOf('<programme');
      this.rest = start >= 0 ? this.rest.slice(start) : this.rest.slice(-20);
      return;
    }
    const fertig = this.rest.slice(0, ende);
    this.rest = this.rest.slice(ende + 12);
    for (const block of fertig.split('</programme>')) this.lies(block);
  }

  private lies(block: string): void {
    const kopf = /<programme\b([^>]*)>/.exec(block)?.[1];
    if (!kopf) return;
    const attr = (n: string): string => new RegExp(`\\b${n}=["']([^"']*)["']`).exec(kopf)?.[1] ?? '';
    const id = epgSchluessel(entschluessele(attr('channel')));
    if (!this.gesucht.has(id)) return;
    const start = xmltvZeit(attr('start'));
    const ende = xmltvZeit(attr('stop'));
    if (start === null || ende === null || ende < this.jetzt || start > this.jetzt + 24 * STUNDE) return;
    const titel = /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(block)?.[1];
    if (!titel) return;
    const liste = this.programme.get(id);
    const programm = { start, ende, titel: entschluessele(titel) };
    if (liste) liste.push(programm);
    else this.programme.set(id, [programm]);
  }

  fertig(): Map<string, Programm[]> {
    for (const liste of this.programme.values()) liste.sort((a, b) => a.start - b.start);
    return this.programme;
  }
}

async function oeffne(url: string): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  if (istNativ) {
    const { status, bytes } = await nativHoleBytes(url, 60_000).catch(() => {
      throw new NetzFehler('netzwerk');
    });
    const art = artAusStatus(status);
    if (art) throw new NetzFehler(art);
    return new Blob([bytes]).stream();
  }
  try {
    const { antwort } = await fetchMitLimit(url, 60_000);
    const art = artAusStatus(antwort.status);
    if (art) throw new NetzFehler(art);
    if (!antwort.body) throw new NetzFehler('format');
    return antwort.body;
  } catch (e) {
    throw e instanceof NetzFehler ? e : new NetzFehler(await unterscheideFehler(url));
  }
}

export async function ladeEpg(abrufUrl: string, tvgIds: Iterable<string>): Promise<Map<string, Programm[]>> {
  const gesucht = new Set([...tvgIds].map(epgSchluessel));
  const strom = await oeffne(abrufUrl);
  let leser = strom.getReader();
  const erstes = await leser.read();
  // gzip am Dateianfang erkennen, statt sich auf Endung oder Header zu verlassen
  const gepackt = erstes.value?.[0] === 0x1f && erstes.value[1] === 0x8b;
  if (gepackt) {
    if (typeof DecompressionStream === 'undefined') throw new NetzFehler('format');
    const quelle = leser;
    const wieder = new ReadableStream<Uint8Array<ArrayBuffer>>({
      start: (c) => {
        if (erstes.value) c.enqueue(erstes.value);
      },
      pull: async (c) => {
        const { done, value } = await quelle.read();
        if (done) c.close();
        else c.enqueue(value);
      },
    });
    leser = wieder.pipeThrough(new DecompressionStream('gzip')).getReader();
  }
  const xmltv = new XmltvLeser(gesucht, Date.now());
  const dekoder = new TextDecoder();
  if (!gepackt && erstes.value) xmltv.fuettere(dekoder.decode(erstes.value, { stream: true }));
  for (;;) {
    const { done, value } = await leser.read();
    if (done) break;
    xmltv.fuettere(dekoder.decode(value, { stream: true }));
  }
  return xmltv.fertig();
}

export function jetztUndDanach(
  epg: ReadonlyMap<string, Programm[]>,
  tvgId: string | null,
  zeit: number,
): { jetzt: Programm | null; danach: Programm | null } {
  const liste = tvgId ? epg.get(epgSchluessel(tvgId)) : undefined;
  if (!liste) return { jetzt: null, danach: null };
  return {
    jetzt: liste.find((p) => p.start <= zeit && zeit < p.ende) ?? null,
    danach: liste.find((p) => p.start > zeit) ?? null,
  };
}
