import { describe, expect, it } from 'vitest';
import { istRadio, nurRadio, ohneRadio, radioQuellenIds } from '../src/lib/radio';
import type { Channel, PlaylistSource } from '../src/types';

function sender(teil: Partial<Channel>): Channel {
  return {
    id: teil.id ?? 'x',
    name: teil.name ?? 'Sender',
    url: teil.url ?? 'http://e.test/stream',
    logo: null,
    group: teil.group ?? 'Ohne Gruppe',
    tvgId: null,
    quelleId: teil.quelleId ?? 'q',
    status: 'unbekannt',
    zuletztGeprueft: null,
    badges: [],
    nummer: null,
    land: null,
  };
}

function quelle(teil: Partial<PlaylistSource>): PlaylistSource {
  return { id: teil.id ?? 'q', name: teil.name ?? 'Liste', url: teil.url ?? null, dateiName: null, aktiv: true, zuletztGeladen: null, vorschlag: false, senderAnzahl: 0 };
}

describe('radio-erkennung', () => {
  it('erkennt radio-browser-Quellen an der Adresse', () => {
    const q = [quelle({ id: 'r', url: 'https://de1.api.radio-browser.info/m3u/stations/bycountrycodeexact/DE' }), quelle({ id: 't', url: 'https://iptv-org.github.io/iptv/countries/de.m3u' })];
    const ids = radioQuellenIds(q);
    expect(ids.has('r')).toBe(true);
    expect(ids.has('t')).toBe(false);
  });

  it('erkennt „Radio" im Quellennamen', () => {
    expect(radioQuellenIds([quelle({ id: 'n', name: 'Radio Deutschland' })]).has('n')).toBe(true);
  });

  it('nimmt Sender einer Radioquelle als Radio', () => {
    const ids = new Set(['r']);
    expect(istRadio(sender({ quelleId: 'r', name: 'Egal FM' }), ids)).toBe(true);
    expect(istRadio(sender({ quelleId: 'tv', name: 'ZDF', url: 'http://e.test/zdf.m3u8' }), ids)).toBe(false);
  });

  it('erkennt Audio-Endungen und Namen auch ohne Radioquelle', () => {
    const leer = new Set<string>();
    expect(istRadio(sender({ url: 'http://e.test/stream.mp3' }), leer)).toBe(true);
    expect(istRadio(sender({ name: 'Antenne Bayern', group: 'Webradio' }), leer)).toBe(true);
    expect(istRadio(sender({ name: 'Das Erste', url: 'http://e.test/live.m3u8' }), leer)).toBe(false);
  });

  it('teilt eine Liste in Radio und TV', () => {
    const ids = new Set(['r']);
    const liste = [sender({ id: '1', quelleId: 'r' }), sender({ id: '2', quelleId: 'tv', url: 'http://e.test/a.m3u8' })];
    expect(nurRadio(liste, ids).map((s) => s.id)).toEqual(['1']);
    expect(ohneRadio(liste, ids).map((s) => s.id)).toEqual(['2']);
  });
});
