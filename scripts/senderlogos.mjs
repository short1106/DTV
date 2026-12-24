/* global fetch, URL, console */
// Erzeugt src/daten/senderlogos.json aus der freien Senderdatenbank von iptv-org.
// Aufruf: node scripts/senderlogos.mjs
import { writeFileSync } from 'node:fs';

const API = 'https://iptv-org.github.io/api/';
// Vorn stehende Länder gewinnen, wenn ein Name mehrfach vorkommt.
const LAENDER = ['DE', 'AT', 'CH', 'LI', 'LU', 'UK', 'FR', 'IT', 'ES', 'NL', 'BE', 'PL', 'TR', 'INT'];
const hole = async (name) => (await fetch(`${API}${name}.json`)).json();
const [sender, logos] = await Promise.all([hole('channels'), hole('logos')]);

const beste = new Map();
for (const l of logos) {
  if (!l.in_use || l.feed || !/^https:/.test(l.url)) continue;
  // PNG vor SVG: alte WebViews messen SVG ohne feste Größe falsch.
  const punkte = (l.format === 'SVG' ? 0 : 1000) + Math.min(l.width ?? 0, 999);
  if (punkte > (beste.get(l.channel)?.punkte ?? -1)) beste.set(l.channel, { punkte, url: l.url });
}
const liste = sender
  .filter((s) => LAENDER.includes(s.country) && !s.is_nsfw && !s.closed && beste.has(s.id))
  .sort((a, b) => LAENDER.indexOf(a.country) - LAENDER.indexOf(b.country) || (a.id < b.id ? -1 : 1))
  .map((s) => [s.id, [s.name, ...s.alt_names.filter((n) => /[a-z]/i.test(n))].join('|'), beste.get(s.id).url.replace('https://i.imgur.com/', '~')]);
writeFileSync(new URL('../src/daten/senderlogos.json', import.meta.url), `[\n${liste.map((z) => JSON.stringify(z)).join(',\n')}\n]\n`);
console.log(`${liste.length} Sender`);
