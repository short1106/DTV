import { describe, expect, it } from 'vitest';
import { logoFinder } from '../src/lib/logodaten';
import { DUNKLE_PLATTE, HELLE_PLATTE, werteLogoAus } from '../src/lib/logofarbe';
import { bloecke, fensterStart, fortschritt, nachbar, zappListe } from '../src/lib/programmplan';
import { senderbild } from '../src/lib/senderbild';
import type { Channel } from '../src/types';

const sender = (id: string, teil: Partial<Channel> = {}): Channel => ({
  id,
  name: id,
  url: `https://beispiel.de/${id}.m3u8`,
  logo: null,
  group: 'A',
  tvgId: null,
  quelleId: 'q',
  status: 'unbekannt',
  zuletztGeprueft: null,
  badges: [],
  nummer: null,
  land: null,
  ...teil,
});

describe('Senderbild', () => {
  it('bleibt für denselben Namen gleich', () => {
    expect(senderbild({ name: 'arte', group: 'Kultur' })).toEqual(senderbild({ name: 'arte ', group: 'Kultur' }));
  });
  it('unterscheidet viele Sender', () => {
    const bilder = new Set(Array.from({ length: 200 }, (_, i) => JSON.stringify(senderbild({ name: `Sender ${i}`, group: '' }))));
    expect(bilder.size).toBeGreaterThan(30);
  });
  it('richtet das Motiv nach dem Thema', () => {
    const motiv = (name: string, group: string) => senderbild({ name, group }).formen.map(([d]) => d);
    expect(motiv('X1', 'Sports')).toEqual(motiv('Y2', 'Sport'));
    expect(motiv('X1', 'Sports')).not.toEqual(motiv('X1', 'News'));
  });
});

describe('Programmplan', () => {
  const min = 60_000;
  it('beginnt zur halben Stunde', () => {
    expect(fensterStart(Date.UTC(2026, 0, 1, 20, 44))).toBe(Date.UTC(2026, 0, 1, 20, 30));
  });
  it('schneidet am Fenster ab, markiert Laufendes und lässt Überlappungen weg', () => {
    const p = (a: number, b: number) => ({ start: a * min, ende: b * min, titel: `${a}` });
    const b = bloecke([p(-30, 30), p(0, 30), p(30, 90), p(90, 200), p(300, 400)], 0, 120 * min, 10 * min);
    expect(b.map((x) => [x.programm.titel, x.links, x.breite, x.laeuft])).toEqual([
      ['-30', 0, 25, true],
      ['30', 25, 50, false],
      ['90', 75, 25, false],
    ]);
  });
  it('rechnet den Fortschritt ohne Division durch null', () => {
    expect(fortschritt({ start: 0, ende: 100, titel: '' }, 25)).toBe(25);
    expect(fortschritt({ start: 5, ende: 5, titel: '' }, 5)).toBe(0);
  });
});

describe('Zappen', () => {
  const [a, b, c, d] = [sender('a'), sender('b'), sender('c', { status: 'tot' }), sender('d', { group: 'B' })];
  it('nimmt Favoriten, wenn der Sender dazugehört', () => {
    expect(zappListe(a, [d, a], [a, b, c, d]).map((s) => s.id)).toEqual(['d', 'a']);
  });
  it('nimmt sonst die Gruppe ohne tote Sender', () => {
    expect(zappListe(a, [d], [a, b, c, d]).map((s) => s.id)).toEqual(['a', 'b']);
  });
  it('läuft im Ring', () => {
    expect(nachbar([a, b, d], 'a', -1)?.id).toBe('d');
    expect(nachbar([a, b, d], 'd', 1)?.id).toBe('a');
    expect(nachbar([a], 'a', 1)).toBeNull();
  });
});

describe('Senderlogos', () => {
  const finde = logoFinder([
    ['RTL.de', 'RTL|RTL Television', '~rtl.png'],
    ['RTLZwei.de', 'RTL Zwei|RTL2', '~rtl2.png'],
    ['RTL.nl', 'RTL', '~falsch.png'],
    ['3sat.de', '3sat', 'https://beispiel.de/3sat.png'],
  ]);
  it.each([
    ['DE: RTL HD', null, 'https://i.imgur.com/rtl.png'],
    ['|DE| RTL2 FHD', null, 'https://i.imgur.com/rtl2.png'],
    ['3sat (720p)', null, 'https://beispiel.de/3sat.png'],
    ['Irgendwas', '3sat.de@SD', 'https://beispiel.de/3sat.png'],
    ['RTL Nitro', null, null],
    ['Radio RTL', null, null],
  ])('%s / %s', (name, tvgId, soll) => expect(finde({ name, tvgId })).toBe(soll));

  const flaeche = (mal: (x: number, y: number) => readonly [number, number, number, number]) =>
    new Uint8ClampedArray(Array.from({ length: 64 }, (_, i) => [...mal(i % 8, Math.floor(i / 8))]).flat());
  it('legt weiße Logos auf dunklen und schwarze auf hellen Grund', () => {
    const logo = (w: number) => werteLogoAus(flaeche((x) => (x > 2 && x < 6 ? [w, w, w, 255] : [0, 0, 0, 0])), 8);
    expect(logo(255)).toEqual({ platte: DUNKLE_PLATTE, deckend: false, farbe: null, zoom: 1 });
    expect(logo(0)).toEqual({ platte: HELLE_PLATTE, deckend: false, farbe: null, zoom: 1 });
  });
  it('setzt den Hintergrund deckender Logos fort und findet ihre Farbe', () => {
    const l = werteLogoAus(flaeche((x, y) => (x > 2 && x < 5 && y > 2 && y < 5 ? [255, 255, 255, 255] : [200, 20, 40, 255])), 8);
    expect(l).toEqual({ platte: '#c81428', deckend: true, farbe: '#c81428', zoom: 1 });
  });
  it('gleicht leeren Rand aus, aber nur bei mittigem Motiv', () => {
    const logo = (von: number) => werteLogoAus(flaeche((x, y) => (x >= von && x < von + 4 && y > 1 && y < 6 ? [0, 0, 0, 255] : [0, 0, 0, 0])), 8).zoom;
    expect(logo(2)).toBe(1.9);
    expect(logo(0)).toBe(1);
  });
});
