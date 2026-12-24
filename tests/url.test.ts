import { describe, expect, it } from 'vitest';
import { embedInfo, loeseUrlAuf, mitProxy, normalisiereUrl, streamTyp } from '../src/lib/url';
import { istNeuer } from '../src/lib/version';

describe('normalisiereUrl', () => {
  it.each([
    ['HTTPS://Beispiel.DE:443/a//b/#x', 'https://beispiel.de/a/b'],
    ['http://x.de', 'http://x.de/'],
    [' https://x.de/a?b=1&c=2 ', 'https://x.de/a?b=1&c=2'],
    ['kein url', 'kein url'],
  ])('%s', (ein, aus) => expect(normalisiereUrl(ein)).toBe(aus));
});

describe('loeseUrlAuf', () => {
  it('lässt nur Stream-Protokolle zu', () => {
    expect(loeseUrlAuf('rtmp://x.de/a')).toBe('rtmp://x.de/a');
    expect(loeseUrlAuf('file:///etc/passwd')).toBeNull();
    expect(loeseUrlAuf('a.m3u8', 'https://x.de/b/c.m3u')).toBe('https://x.de/b/a.m3u8');
  });
});

describe('streamTyp', () => {
  it.each([
    ['https://x.de/a.m3u8?t=1', 'hls'],
    ['https://x.de/a.mpd', 'dash'],
    ['https://x.de/film.MP4', 'datei'],
    ['https://x.de/play?file=a.m3u8', 'hls'],
    ['https://x.de/live', 'unbekannt'],
    ['rtmp://x.de/a', 'protokoll'],
    ['https://youtu.be/x6XVbD7Ln78', 'embed'],
  ])('%s → %s', (url, typ) => expect(streamTyp(url)).toBe(typ));
});

describe('embedInfo', () => {
  it('baut Einbettungen', () => {
    expect(embedInfo('https://www.youtube.com/watch?v=x6XVbD7Ln78')?.embedUrl).toContain('/embed/x6XVbD7Ln78');
    expect(embedInfo('https://www.youtube.com/channel/UCabc/live')?.embedUrl).toContain('live_stream?channel=UCabc');
    expect(embedInfo('https://www.twitch.tv/kanal', 'tv.de')?.embedUrl).toBe(
      'https://player.twitch.tv/?channel=kanal&parent=tv.de&autoplay=true',
    );
    expect(embedInfo('https://www.dailymotion.com/video/x1abc_titel')?.embedUrl).toContain('video=x1abc');
  });
  it('erkennt nicht einbettbare Seiten und fremde Adressen', () => {
    expect(embedInfo('https://www.youtube.com/euronews/live')).toEqual({ dienst: 'YouTube', embedUrl: null });
    expect(embedInfo('https://notyoutube.com/watch?v=x6XVbD7Ln78')).toBeNull();
  });
});

describe('mitProxy', () => {
  const ziel = 'https://x.de/a?b=$&c';
  const kodiert = encodeURIComponent(ziel);
  it.each([
    ['https://p.de/?u={url}&z=1', `https://p.de/?u=${kodiert}&z=1`],
    ['https://p.de/{rohurl}', `https://p.de/${ziel}`],
    ['https://p.de/?u=', `https://p.de/?u=${kodiert}`],
    ['https://p.de/', `https://p.de/${ziel}`],
    ['', ziel],
  ])('%s', (vorlage, aus) => expect(mitProxy(vorlage, ziel)).toBe(aus));
});

describe('istNeuer', () => {
  it.each([
    ['v1.10.0', '1.9.3', true],
    ['1.0.0', '1.0.0', false],
    ['v1.0.1', '1.1.0', false],
    ['2.0', '1.9.9', true],
  ])('%s gegen %s', (neu, alt, soll) => expect(istNeuer(neu, alt)).toBe(soll));
});
