import { describe, expect, it } from 'vitest';
import { dedupliziere, gruppenVon, normalisiereName, parseM3u, senderId } from '../src/lib/m3u';

const parse = (text: string, basis?: string) => parseM3u(text, 'q1', basis);

describe('parseM3u', () => {
  it('liest alle Attribute', () => {
    const { sender } = parse(
      '#EXTM3U\n#EXTINF:-1 tvg-id="DasErste.de" tvg-logo="https://x.de/l.png" tvg-chno="1" tvg-country="DE" group-title="Germany",Das Erste Ⓖ\nhttps://x.de/a.m3u8',
    );
    expect(sender).toHaveLength(1);
    expect(sender[0]).toMatchObject({
      name: 'Das Erste',
      url: 'https://x.de/a.m3u8',
      logo: 'https://x.de/l.png',
      group: 'Germany',
      tvgId: 'DasErste.de',
      nummer: '1',
      land: 'DE',
      quelleId: 'q1',
      status: 'unbekannt',
      zuletztGeprueft: null,
      badges: ['geo'],
    });
  });

  it('verträgt BOM, CRLF, Leerzeilen und unbekannte Tags', () => {
    const { sender } = parse('\uFEFF#EXTM3U\r\n\r\n#EXTINF:-1,A\r\n#EXTVLCOPT:http-user-agent=X\r\nhttps://x.de/a.m3u8\r\n');
    expect(sender.map((s) => s.name)).toEqual(['A']);
  });

  it('trennt Kommas in Attributen vom Namen', () => {
    const { sender } = parse('#EXTINF:-1 group-title="News, Politik",Sender, der Zweite\nhttps://x.de/a.m3u8');
    expect(sender[0]).toMatchObject({ group: 'News, Politik', name: 'Sender, der Zweite' });
  });

  it('übersteht kaputte Anführungszeichen, fehlende Namen und Müllzeilen', () => {
    const { sender, uebersprungen } = parse(
      '#EXTINF:-1 tvg-id="kaputt group-title=X,Name\nhttps://x.de/1.m3u8\n#EXTINF:-1\nhttps://y.de/2.m3u8\n#EXTINF:-1,Müll\ndas ist keine adresse\n#EXTINF:-1,Ohne Adresse',
    );
    expect(sender.map((s) => s.name)).toEqual(['Name', 'y.de']);
    expect(uebersprungen).toBe(2);
  });

  it('überspringt [NO PUBLIC STREAM] und gefährliche Protokolle', () => {
    const { sender, uebersprungen } = parse('#EXTINF:-1,A\n[NO PUBLIC STREAM]\n#EXTINF:-1,B\njavascript:alert(1)\n#EXTINF:-1,C\nhttps://x.de/c.m3u8');
    expect(sender.map((s) => s.name)).toEqual(['C']);
    expect(uebersprungen).toBe(2);
  });

  it('löst relative Adressen gegen die Quelle auf', () => {
    const text = '#EXTINF:-1,A\n../live/a.m3u8';
    expect(parse(text, 'https://x.de/listen/tv.m3u').sender[0]?.url).toBe('https://x.de/live/a.m3u8');
    expect(parse(text).sender).toHaveLength(0);
  });

  it('erkennt alle Marker und Dienste', () => {
    const { sender } = parse(
      '#EXTINF:-1,A Ⓢ\nhttps://x.de/a.m3u8\n#EXTINF:-1,B [Geo-blocked]\nhttps://x.de/b.m3u8\n#EXTINF:-1,C\nhttps://www.youtube.com/watch?v=x6XVbD7Ln78\n#EXTINF:-1,D Ⓣ\nhttps://twitch.tv/d',
    );
    expect(sender.map((s) => [s.name, s.badges])).toEqual([
      ['A', ['abo']],
      ['B', ['geo']],
      ['C', ['youtube']],
      ['D', ['twitch']],
    ]);
  });

  it('kennt #EXTGRP und entfernt Kodi-Zusätze', () => {
    const { sender } = parse('#EXTINF:-1,A\n#EXTGRP:Sport\nhttps://x.de/a.m3u8|User-Agent=Mozilla');
    expect(sender[0]).toMatchObject({ group: 'Sport', url: 'https://x.de/a.m3u8' });
  });

  it('hält einen einzelnen HLS-Stream nicht für eine Senderliste', () => {
    expect(parse('#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\nhttps://x.de/seg1.ts').sender).toHaveLength(0);
  });
});

describe('Deduplizierung', () => {
  it('fasst gleichen Namen und gleiche Adresse zusammen', () => {
    const { sender, duplikate } = parse('#EXTINF:-1,ZDF (720p)\nhttps://X.de:443/a.m3u8\n#EXTINF:-1,zdf Ⓖ\nhttps://x.de/a.m3u8#t');
    expect(sender).toHaveLength(1);
    expect(duplikate).toBe(1);
  });

  it('behält gleiche Namen mit anderer Adresse', () => {
    expect(parse('#EXTINF:-1,ZDF\nhttps://x.de/a.m3u8\n#EXTINF:-1,ZDF\nhttps://x.de/a.m3u8?v=2').sender).toHaveLength(2);
  });

  it('arbeitet über Quellen hinweg und behält den ersten', () => {
    const a = parseM3u('#EXTINF:-1,A\nhttps://x.de/a.m3u8', 'q1').sender;
    const b = parseM3u('#EXTINF:-1,A\nhttps://x.de/a.m3u8', 'q2').sender;
    expect(dedupliziere([...a, ...b]).map((s) => s.quelleId)).toEqual(['q1']);
  });

  it('normalisiert Namen und liefert stabile Kennungen', () => {
    expect(normalisiereName('  Das  ERSTE (1080p) [Not 24/7]')).toBe('das erste');
    expect(senderId('A', 'https://x.de/a')).toBe(senderId('a', 'https://X.de/a/'));
  });

  it('teilt kombinierte Gruppen', () => {
    const { sender } = parse('#EXTINF:-1 group-title="Animation;Kids",A\nhttps://x.de/a.m3u8');
    expect(sender.flatMap(gruppenVon)).toEqual(['Animation', 'Kids']);
  });

  it('liest radio-browser-Listen samt UUID-Zeilen', () => {
    const { sender, uebersprungen } = parse(
      '#EXTM3U\n#EXTINF:-1 tvg-logo="https://r.de/l.png" group-title="Pop",Radio Eins\n#RADIOBROWSERUUID:abc-123\nhttps://stream.r.de/eins\n#EXTINF:1,Jazz FM\nhttps://stream.r.de/jazz',
    );
    expect(sender.map((s) => s.name)).toEqual(['Radio Eins', 'Jazz FM']);
    expect(sender[0]?.group).toBe('Pop');
    expect(sender[0]?.logo).toBe('https://r.de/l.png');
    expect(uebersprungen).toBe(0);
  });
});
