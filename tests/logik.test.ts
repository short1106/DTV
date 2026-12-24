import { describe, expect, it } from 'vitest';
import { gleicheAb } from '../src/konto/abgleich';
import { deriveKeys, recId } from '../src/konto/dulidan-konto.js';
import { epgSchluessel, jetztUndDanach, XmltvLeser, xmltvZeit } from '../src/lib/epg';
import { bewerte } from '../src/lib/raum';

describe('Dulidan-Konto', () => {
  it('trifft die Prüfwerte des Protokolls', async () => {
    const keys = await deriveKeys(' Max@Dulidan.DE ', 'Pässwört-ÄÖÜ 2026!');
    expect(keys.authPw).toBe('0d281f0daf53bb2ec27d4e74ed8f3718c8a4d233b7a65abf5a8f270b9648d3ee');
    expect(await recId(keys, 'bm', 'https://example.org/ä')).toBe('bb1ddb4a12b6fbaf8c6dc2ab554f3d0c');
  });
});

describe('gleicheAb', () => {
  const m = (o: Record<string, string>): Map<string, string> => new Map(Object.entries(o));
  it('vereint beim ersten Mal beide Seiten', () => {
    const r = gleicheAb(m({ a: '1' }), m({}), [{ schluessel: 'b', wert: '2' }]);
    expect(Object.fromEntries(r.lokal)).toEqual({ a: '1', b: '2' });
    expect(r.senden).toEqual([{ schluessel: 'a', wert: '1' }]);
  });
  it('überträgt Löschungen in beide Richtungen', () => {
    const r = gleicheAb(m({ b: '2' }), m({ a: '1', b: '2' }), [{ schluessel: 'b', wert: null }]);
    expect(r.lokal.size).toBe(0);
    expect(r.senden).toEqual([{ schluessel: 'a', wert: null }]);
  });
  it('lässt lokale Änderungen gegen fremde Löschung gewinnen', () => {
    const r = gleicheAb(m({ a: '2' }), m({ a: '1' }), [{ schluessel: 'a', wert: null }]);
    expect(r.senden).toEqual([{ schluessel: 'a', wert: '2' }]);
  });
  it('fragt bei beidseitiger Änderung nach und kommt danach zur Ruhe', () => {
    const r = gleicheAb(m({ a: '2' }), m({ a: '1' }), [{ schluessel: 'a', wert: '3' }], (_k, _l, f) => f);
    expect(r.lokal.get('a')).toBe('3');
    expect(r.senden).toEqual([]);
    expect(gleicheAb(r.lokal, r.basis, []).senden).toEqual([]);
  });
});

describe('EPG', () => {
  it('liest Zeiten mit Zeitzone', () => {
    expect(xmltvZeit('20260131201500 +0100')).toBe(Date.UTC(2026, 0, 31, 19, 15));
    expect(xmltvZeit('quatsch')).toBeNull();
  });
  it('liest XMLTV auch in kleinsten Stücken', () => {
    const jetzt = Date.UTC(2026, 0, 31, 19, 30);
    const xml =
      '<tv><channel id="ZDF.de"/><programme start="20260131201500 +0100" stop="20260131210000 +0100" channel="ZDF.de"><title lang="de">Krimi &amp; Co</title></programme>' +
      '<programme start="20260131210000 +0100" stop="20260131220000 +0100" channel="ZDF.de"><title>heute</title></programme>' +
      '<programme start="20260131201500 +0100" stop="20260131210000 +0100" channel="Fremd"><title>Nein</title></programme></tv>';
    for (const groesse of [1, 7, 5000]) {
      const leser = new XmltvLeser(new Set([epgSchluessel('ZDF.de@SD')]), jetzt);
      for (let i = 0; i < xml.length; i += groesse) leser.fuettere(xml.slice(i, i + groesse));
      const epg = leser.fertig();
      expect(epg.size).toBe(1);
      const { jetzt: laeuft, danach } = jetztUndDanach(epg, 'zdf.de', jetzt);
      expect([laeuft?.titel, danach?.titel]).toEqual(['Krimi & Co', 'heute']);
    }
  });
});

describe('räumliche Navigation', () => {
  const r = (left: number, top: number, w = 10, h = 10) => ({ left, top, right: left + w, bottom: top + h });
  it('kennt die Richtung', () => {
    expect(bewerte(r(0, 0), r(20, 0), 'rechts')).not.toBeNull();
    expect(bewerte(r(0, 0), r(20, 0), 'links')).toBeNull();
  });
  it('bevorzugt die gleiche Zeile vor näheren schrägen Zielen', () => {
    const gerade = bewerte(r(0, 0), r(80, 0), 'rechts') ?? Infinity;
    const schraeg = bewerte(r(0, 0), r(20, 30), 'rechts') ?? Infinity;
    expect(gerade).toBeLessThan(schraeg);
  });
});
