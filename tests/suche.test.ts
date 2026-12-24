import { describe, expect, it } from 'vitest';
import { parseM3u } from '../src/lib/m3u';
import { markiereTreffer, normalisiereText, sucheSender } from '../src/lib/text';

const { sender } = parseM3u(
  ['Küche TV|Kochen', 'Münchner Fenster|Regional', 'TV München|Regional', 'Straße 1|Doku', 'Télé Paris|France']
    .map((z, i) => `#EXTINF:-1 group-title="${z.split('|')[1]}",${z.split('|')[0]}\nhttps://x.de/${i}.m3u8`)
    .join('\n'),
  'q',
);
const suche = (q: string): string[] => sucheSender(sender, q).map((s) => s.name);

describe('sucheSender', () => {
  it.each(['kuche', 'kueche', 'KÜCHE', 'Ku\u0308che'])('findet Umlaute mit „%s"', (q) => expect(suche(q)).toEqual(['Küche TV']));
  it('kennt ß und Akzente', () => {
    expect(suche('strasse')).toEqual(['Straße 1']);
    expect(suche('tele')).toEqual(['Télé Paris']);
  });
  it('sucht in Gruppen und verknüpft Wörter', () => {
    expect(suche('regional')).toHaveLength(2);
    expect(suche('regional tv')).toEqual(['TV München']);
  });
  it('stellt Treffer am Namensanfang nach vorn', () => expect(suche('münch')).toEqual(['Münchner Fenster', 'TV München']));
  it('liefert ohne Anfrage alles', () => expect(suche('  ')).toHaveLength(5));
});

describe('markiereTreffer', () => {
  const treffer = (text: string, q: string): string[] => markiereTreffer(text, q).filter((s) => s.treffer).map((s) => s.text);
  it('markiert im Originaltext', () => {
    expect(treffer('Küche TV', 'kueche')).toEqual(['Küche']);
    expect(treffer('Küche TV', 'kuch')).toEqual(['Küch']);
    expect(treffer('Straße 1', 'strasse')).toEqual(['Straße']);
    expect(treffer('ZDF', 'x')).toEqual([]);
  });
  it('verändert den Text nie', () =>
    expect(markiereTreffer('Süß & Söhne 😀', 'so').map((s) => s.text).join('')).toBe('Süß & Söhne 😀'));
});

it('normalisiereText', () => expect(normalisiereText('  ÄÖÜ  ß ')).toBe('aou ss'));
