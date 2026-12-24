import { describe, expect, it } from 'vitest';
import { dekodiereZiel, kodiereZiel as kodiereWorker, proxyZiel, schreibePlaylistUm } from '../worker/src/rewrite';
import { kodiereZiel as kodiereClient } from '../src/lib/proxy';
import masterFix from './fixtures/master.m3u8?raw';
import mediaFix from './fixtures/media.m3u8?raw';

const PROXY = 'https://proxy.test';
const MASTER_BASIS = 'https://cdn.example.com/live/stream/master.m3u8';
const MEDIA_BASIS = 'https://cdn.example.com/live/stream/360p/index.m3u8';

/** Holt die dekodierte Ziel-Adresse aus einer `…/p?u=`-Adresse. */
function zielAus(proxied: string): string {
  const u = new URL(proxied).searchParams.get('u');
  if (!u) throw new Error('kein u-Parameter');
  return dekodiereZiel(u);
}

/** Alle in der umgeschriebenen Playlist vorkommenden Proxy-Adressen. */
function proxyAdressen(text: string): string[] {
  return [...text.matchAll(/https:\/\/proxy\.test\/p\?u=[\w-]+/g)].map((m) => m[0]);
}

describe('kodiereZiel', () => {
  it('ist bei Client und Worker identisch', () => {
    for (const u of ['https://a.de/x.ts', 'http://b.de/seg?token=1&x=ä', 'https://c.de/p/ü/0001.ts']) {
      expect(kodiereClient(u)).toBe(kodiereWorker(u));
    }
  });

  it('ist umkehrbar (base64url, round-trip)', () => {
    const u = 'https://cdn.example.com/x/y z/ö.ts?token=a+b/c';
    expect(dekodiereZiel(kodiereWorker(u))).toBe(u);
  });

  it('proxyZiel baut die erwartete Adresse', () => {
    expect(proxyZiel(PROXY, 'https://a.de/s.ts')).toBe(`${PROXY}/p?u=${kodiereWorker('https://a.de/s.ts')}`);
    // Mehrfache Schrägstriche am Ende der Basis werden gekürzt.
    expect(proxyZiel('https://proxy.test//', 'https://a.de/s.ts')).toBe(proxyZiel(PROXY, 'https://a.de/s.ts'));
  });
});

describe('schreibePlaylistUm – Master-Playlist', () => {
  const aus = schreibePlaylistUm(masterFix, MASTER_BASIS, PROXY);
  const ziele = proxyAdressen(aus).map(zielAus);

  it('schreibt relative Varianten gegen die Basis absolut um', () => {
    expect(ziele).toContain('https://cdn.example.com/live/stream/360p/index.m3u8');
  });
  it('behält absolute Varianten (anderer Host) bei', () => {
    expect(ziele).toContain('https://cdn2.example.com/720p/index.m3u8');
  });
  it('schreibt EXT-X-MEDIA-URI um', () => {
    expect(ziele).toContain('https://cdn.example.com/live/stream/audio/de.m3u8');
  });
  it('schreibt EXT-X-I-FRAME-STREAM-INF-URI um', () => {
    expect(ziele).toContain('https://cdn.example.com/live/stream/iframe/360.m3u8');
  });
  it('lässt die STREAM-INF-Tagzeilen unangetastet', () => {
    expect(aus).toContain('#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1280x720,AUDIO="aud"');
  });
});

describe('schreibePlaylistUm – Media-Playlist', () => {
  const aus = schreibePlaylistUm(mediaFix, MEDIA_BASIS, PROXY);
  const ziele = proxyAdressen(aus).map(zielAus);

  it('schreibt den Schlüssel (EXT-X-KEY URI) um', () => {
    expect(aus).toMatch(/#EXT-X-KEY:METHOD=AES-128,URI="https:\/\/proxy\.test\/p\?u=[\w-]+",IV=/);
    expect(ziele).toContain('https://keys.example.com/key?id=5');
  });
  it('schreibt die Init-Map (EXT-X-MAP URI) um', () => {
    expect(ziele).toContain('https://cdn.example.com/live/stream/360p/init.mp4');
  });
  it('löst einfache und verschachtelte relative Segmentpfade auf', () => {
    expect(ziele).toContain('https://cdn.example.com/live/stream/360p/seg/0001.ts');
    expect(ziele).toContain('https://cdn.example.com/live/stream/other/0003.ts');
  });
  it('behält Query-Parameter an Segmenten', () => {
    expect(ziele).toContain('https://cdn.example.com/live/stream/360p/seg/0002.ts?token=abc123');
  });
  it('behält absolute Segmente bei', () => {
    expect(ziele).toContain('https://cdn3.example.com/abs/0004.ts');
  });
  it('fasst METHOD=NONE nicht an (kein URI)', () => {
    expect(aus).toContain('#EXT-X-KEY:METHOD=NONE');
  });
});
