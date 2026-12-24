import type { PlaylistSource } from '../types';
import { hash } from './url';

const IPTV_ORG = 'https://iptv-org.github.io/iptv';

export const RIESEN_LISTE = `${IPTV_ORG}/index.m3u`;

// Radio: die Gemeinschaftsdatenbank radio-browser.info liefert fertige M3U-Listen.
const RADIO = 'https://de1.api.radio-browser.info/m3u/stations';
const RADIO_PARAM = 'hidebroken=true&order=clickcount&reverse=true';
const radioLand = (code: string): string => `${RADIO}/bycountrycodeexact/${code}?${RADIO_PARAM}`;
const radioWeltweit = (limit: number): string => `${RADIO}/search?limit=${limit}&${RADIO_PARAM}`;

const VORSCHLAEGE: [string, string][] = [
  ['Deutschland', `${IPTV_ORG}/countries/de.m3u`],
  ['Österreich', `${IPTV_ORG}/countries/at.m3u`],
  ['Schweiz', `${IPTV_ORG}/countries/ch.m3u`],
  ['Deutschsprachig', `${IPTV_ORG}/languages/deu.m3u`],
  ['Filme', `${IPTV_ORG}/categories/movies.m3u`],
  ['Serien', `${IPTV_ORG}/categories/series.m3u`],
  ['Dokus', `${IPTV_ORG}/categories/documentary.m3u`],
  ['Nachrichten', `${IPTV_ORG}/categories/news.m3u`],
  ['Sport', `${IPTV_ORG}/categories/sports.m3u`],
  ['Musik', `${IPTV_ORG}/categories/music.m3u`],
  ['Kinder', `${IPTV_ORG}/categories/kids.m3u`],
  ['Europa', `${IPTV_ORG}/regions/eur.m3u`],
  ['Alle Sender weltweit', RIESEN_LISTE],
  ['Free-TV', 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8'],
  // Radio (radio-browser.info)
  ['Radio Deutschland', radioLand('DE')],
  ['Radio Österreich', radioLand('AT')],
  ['Radio Schweiz', radioLand('CH')],
  ['Radio weltweit (Top 5000)', radioWeltweit(5000)],
  ['Alle Radiosender weltweit', radioWeltweit(100000)],
];

export const vorschlagsQuellen = (): PlaylistSource[] =>
  VORSCHLAEGE.map(([name, url]) => ({
    id: hash(url),
    name,
    url,
    dateiName: null,
    aktiv: false,
    zuletztGeladen: null,
    vorschlag: true,
    senderAnzahl: 0,
  }));

export const QUELL_REPOS: [string, string][] = [
  ['iptv-org/iptv', 'https://github.com/iptv-org/iptv'],
  ['Free-TV/IPTV', 'https://github.com/Free-TV/IPTV'],
];

/** Öffentliche CORS-Proxies. Fremde Dienste ohne Gewähr. */
export const PROXY_AUSWAHL: { name: string; url: string }[] = [
  { name: 'AllOrigins', url: 'https://api.allorigins.win/raw?url={url}' },
  { name: 'corsproxy.io', url: 'https://corsproxy.io/?url={url}' },
  { name: 'CodeTabs', url: 'https://api.codetabs.com/v1/proxy/?quest={url}' },
  { name: 'cors.eu.org', url: 'https://cors.eu.org/{rohurl}' },
];

export const STANDARD_PROXY = 'https://api.allorigins.win/raw?url={url}';
