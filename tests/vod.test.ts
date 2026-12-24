import { describe, expect, it } from 'vitest';
import type { VodItem } from '../src/types';
import { alleGenres, jahrAusTitel, mergeSchluessel, normalisiereTitel, vereine } from '../src/lib/vod/normalisierung';
import { dauerMinuten, filmUrl, folgeUrl, leseFilme, leseKategorien, leseSerien, leseSerienInfo } from '../src/lib/vod/xtream-vod';
import { archivePoster, archiveSucheUrl, leseArchive, waehleMp4 } from '../src/lib/vod/archive';
import { leseMediathek } from '../src/lib/vod/mediathek';
import { leseTmdbTreffer, tmdbSucheUrl } from '../src/lib/vod/tmdb';

const LOGIN = { host: 'http://srv.example:8080', username: 'u ser', password: 'p/w' };

function film(teil: Partial<VodItem>): VodItem {
  return {
    id: 'x', titel: 'T', originalTitel: null, jahr: null, typ: 'film', genre: [], beschreibung: null,
    posterUrl: null, laufzeit: null, quelleId: 'q', quelleName: 'Q', prioritaet: 1, streamUrl: null,
    tmdbId: null, zuletztGesehen: null, ...teil,
  };
}

describe('normalisiereTitel', () => {
  it('ignoriert Artikel, Groß/Klein, Akzente, Jahr und Qualitätstags', () => {
    expect(normalisiereTitel('The Matrix')).toBe('matrix');
    expect(normalisiereTitel('MATRIX (1999) [HD]')).toBe('matrix');
    expect(normalisiereTitel('Amélie')).toBe('amelie');
    expect(normalisiereTitel('Der Untergang 2004 German')).toBe('untergang');
  });
  it('jahrAusTitel findet eine Jahreszahl', () => {
    expect(jahrAusTitel('Dune (2021)')).toBe(2021);
    expect(jahrAusTitel('Ohne Jahr')).toBeNull();
  });
  it('mergeSchluessel trennt Film und Serie', () => {
    expect(mergeSchluessel({ titel: 'Matrix', jahr: 1999, typ: 'film' })).not.toBe(
      mergeSchluessel({ titel: 'Matrix', jahr: 1999, typ: 'serie' }),
    );
  });
});

describe('vereine', () => {
  it('die höchste Priorität gewinnt und ergänzt fehlende Felder', () => {
    const roh = [
      film({ id: 'arch', titel: 'The Matrix', jahr: 1999, prioritaet: 40, posterUrl: 'a.jpg', beschreibung: 'Neo' }),
      film({ id: 'xtr', titel: 'Matrix', jahr: 1999, prioritaet: 100, streamUrl: 'http://s/movie.mp4' }),
    ];
    const aus = vereine(roh);
    expect(aus).toHaveLength(1);
    expect(aus[0]?.id).toBe('xtr'); // höchste Priorität
    expect(aus[0]?.streamUrl).toBe('http://s/movie.mp4');
    expect(aus[0]?.posterUrl).toBe('a.jpg'); // aus dem Duplikat ergänzt
    expect(aus[0]?.beschreibung).toBe('Neo');
  });
  it('verschiedene Jahre bleiben getrennt', () => {
    expect(vereine([film({ titel: 'Dune', jahr: 1984 }), film({ titel: 'Dune', jahr: 2021 })])).toHaveLength(2);
  });
  it('alleGenres sammelt sortiert und ohne Dubletten', () => {
    expect(alleGenres([film({ genre: ['Drama', 'Action'] }), film({ genre: ['Action'] })])).toEqual(['Action', 'Drama']);
  });
});

describe('Xtream-VOD', () => {
  it('baut Film- und Folgen-Adressen mit kodierten Zugangsdaten', () => {
    expect(filmUrl(LOGIN, '123', 'mkv')).toBe('http://srv.example:8080/movie/u%20ser/p%2Fw/123.mkv');
    expect(folgeUrl(LOGIN, '9', 'mp4')).toBe('http://srv.example:8080/series/u%20ser/p%2Fw/9.mp4');
  });
  it('liest Kategorien und mappt Filme inkl. Genre aus der Kategorie', () => {
    const kats = leseKategorien([{ category_id: '2', category_name: 'Action' }]);
    expect(kats).toEqual([{ id: '2', name: 'Action' }]);
    const namen = new Map(kats.map((k) => [k.id, k.name]));
    const filme = leseFilme(
      [{ stream_id: 5, name: 'Film A (2020)', category_id: '2', container_extension: 'mkv', stream_icon: 'p.jpg' }],
      LOGIN, 'q', 'Q', (id) => namen.get(id) ?? null,
    );
    expect(filme).toHaveLength(1);
    expect(filme[0]?.typ).toBe('film');
    expect(filme[0]?.genre).toEqual(['Action']);
    expect(filme[0]?.jahr).toBe(2020);
    expect(filme[0]?.posterUrl).toBe('p.jpg');
    expect(filme[0]?.streamUrl).toBe('http://srv.example:8080/movie/u%20ser/p%2Fw/5.mkv');
  });
  it('liest Serien ohne Stream-Adresse und mappt Staffeln/Folgen', () => {
    const serien = leseSerien([{ series_id: '7', name: 'Serie B', genre: 'Drama, Krimi', cover: 'c.jpg', plot: 'Text' }], 'q', 'Q');
    expect(serien[0]?.typ).toBe('serie');
    expect(serien[0]?.streamUrl).toBeNull();
    expect(serien[0]?.genre).toEqual(['Drama', 'Krimi']);
    expect(serien[0]?.extern).toEqual({ dienst: 'xtream-series', url: '7' });

    const staffeln = leseSerienInfo(
      { episodes: { '1': [{ id: '101', episode_num: 1, title: 'Pilot', container_extension: 'mp4', info: { duration: '00:45:00', plot: 'P' } }] } },
      LOGIN,
    );
    expect(staffeln).toHaveLength(1);
    expect(staffeln[0]?.nummer).toBe(1);
    expect(staffeln[0]?.folgen[0]?.streamUrl).toBe('http://srv.example:8080/series/u%20ser/p%2Fw/101.mp4');
    expect(staffeln[0]?.folgen[0]?.laufzeit).toBe(45);
  });
  it('dauerMinuten versteht hh:mm:ss und reine Minuten', () => {
    expect(dauerMinuten('01:30:00')).toBe(90);
    expect(dauerMinuten('92')).toBe(92);
    expect(dauerMinuten(null)).toBeNull();
  });
});

describe('Internet Archive', () => {
  it('baut die Suchadresse und mappt Treffer', () => {
    expect(archiveSucheUrl('')).toContain('collection%3A%28feature_films%29');
    expect(archiveSucheUrl('matrix')).toContain('mediatype%3A%28movies%29');
    const items = leseArchive(
      { response: { docs: [{ identifier: 'night_of_the_living_dead', title: 'Night of the Living Dead', year: '1968', subject: ['Horror', 'Zombie'] }] } },
      'Internet Archive',
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.jahr).toBe(1968);
    expect(items[0]?.genre).toEqual(['Horror', 'Zombie']);
    expect(items[0]?.posterUrl).toBe(archivePoster('night_of_the_living_dead'));
    expect(items[0]?.streamUrl).toBeNull(); // wird erst beim Abspielen aufgelöst
  });
  it('waehleMp4 bevorzugt eine 512kb-h264-Fassung', () => {
    const roh = { files: [{ name: 'orig.avi' }, { name: 'film_512kb.mp4' }, { name: 'film.mp4' }] };
    expect(waehleMp4(roh, 'id1')).toBe('https://archive.org/download/id1/film_512kb.mp4');
    expect(waehleMp4({ files: [{ name: 'nur.avi' }] }, 'id1')).toBeNull();
  });
});

describe('MediathekView', () => {
  it('mappt Treffer auf abspielbare Filme (HD bevorzugt)', () => {
    const items = leseMediathek(
      { result: { results: [{ channel: 'ARD', topic: 'Tatort', title: 'Der Fall', url_video: 'http://low.mp4', url_video_hd: 'http://hd.mp4', duration: 5400, description: 'D' }] } },
      'Mediatheken',
    );
    expect(items[0]?.titel).toBe('Tatort – Der Fall');
    expect(items[0]?.streamUrl).toBe('http://hd.mp4');
    expect(items[0]?.laufzeit).toBe(90);
    expect(items[0]?.genre).toEqual(['ARD']);
  });
});

describe('TMDB', () => {
  it('baut die Suchadresse je nach Typ', () => {
    expect(tmdbSucheUrl('K', 'film', 'Matrix', 1999)).toMatch(/\/search\/movie\?.*\byear=1999\b/);
    expect(tmdbSucheUrl('K', 'serie', 'Dark', 2017)).toMatch(/\/search\/tv\?.*first_air_date_year=2017/);
  });
  it('mappt den ersten Treffer inkl. Poster und Genres', () => {
    const t = leseTmdbTreffer({ results: [{ id: 603, poster_path: '/p.jpg', overview: 'Neo …', genre_ids: [28, 878], release_date: '1999-03-30' }] });
    expect(t).not.toBeNull();
    expect(t?.tmdbId).toBe(603);
    expect(t?.posterUrl).toBe('https://image.tmdb.org/t/p/w500/p.jpg');
    expect(t?.genre).toEqual(['Action', 'Science Fiction']);
    expect(t?.jahr).toBe(1999);
  });
  it('gibt null ohne Treffer', () => {
    expect(leseTmdbTreffer({ results: [] })).toBeNull();
  });
});
