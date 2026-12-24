import type { Channel } from '../types';

/** Geometrisches Bild eines Senders auf einer Fläche von 120 × 90 */
export interface Senderbild {
  grund: string;
  /** Lesbare Schriftfarbe auf `grund` */
  schrift: string;
  formen: readonly (readonly [pfad: string, farbe: string])[];
}

type Farben = readonly [grund: string, a: string, b: string, c: string];
type Name = 'leuchtturm' | 'auge' | 'meer' | 'klang' | 'hafen' | 'bruecke' | 'berge' | 'gespraech' | 'nacht' | 'globus' | 'topf' | 'projektor' | 'ball';

const DUNKEL = '#17101f';
const HELL = '#f6f3fa';
const kreis = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

const MOTIVE: Record<Name, { farben: Farben; pfade: readonly [string, string, string] }> = {
  leuchtturm: {
    farben: ['#2f43a0', '#a9c4ff', HELL, '#f2708f'],
    pfade: ['M74 24L0 2V46Z', 'M66 30H82L88 90H60Z', 'M66 16H82V30H66zM64.5 45H83.5L85 60H63zM61.5 75H86.5L88 90H60z'],
  },
  auge: { farben: ['#f2708f', DUNKEL, HELL, '#7a1fbf'], pfade: ['M8 45Q60 -14 112 45Q60 104 8 45Z', kreis(60, 45, 22), kreis(60, 45, 10)] },
  meer: { farben: [HELL, '#f2708f', '#1c6b73', '#bfe8d6'], pfade: ['M30 48A30 30 0 0 1 90 48Z', 'M0 48H120V90H0Z', 'M0 58H90V64H0zM30 74H120V80H30z'] },
  klang: {
    farben: ['#7a1fbf', '#e9e4f2', '#f2708f', DUNKEL],
    pfade: ['M14 46H26V90H14zM34 28H46V90H34zM54 12H66V90H54zM74 28H86V90H74zM94 46H106V90H94z', 'M34 52H46V90H34zM74 40H86V90H74z', 'M0 76H120V90H0z'],
  },
  hafen: {
    farben: ['#0f7a62', DUNKEL, '#bfe8d6', '#ffb05c'],
    pfade: ['M10 56H110L94 80H26Z', 'M30 40H48V56H30zM66 40H84V56H66zM48 24H66V40H48z', 'M48 40H66V56H48zM66 24H84V40H66z'],
  },
  bruecke: { farben: ['#a9c4ff', '#2f43a0', DUNKEL, HELL], pfade: ['M0 62A30 30 0 0 1 60 62A30 30 0 0 1 120 62Z', 'M0 62H120V90H0Z', kreis(60, 18, 11)] },
  berge: { farben: ['#c9b3ff', '#2f43a0', DUNKEL, HELL], pfade: ['M-10 90L40 14L90 90Z', 'M50 90L88 38L130 90Z', 'M40 14L55.8 38H24.2Z'] },
  gespraech: {
    farben: [DUNKEL, '#ffb05c', '#f2708f', DUNKEL],
    pfade: ['M10 40A25 25 0 0 1 60 40V65H10Z', 'M60 50A25 25 0 0 0 110 50V25H60Z', kreis(35, 42, 6) + kreis(85, 48, 6)],
  },
  nacht: {
    farben: ['#1c6b73', '#ffe2a0', DUNKEL, '#f2708f'],
    pfade: ['M74.8 16A30 30 0 1 0 89 49A25 25 0 0 1 74.8 16Z', 'M0 90A40 26 0 0 1 80 90zM60 90A40 20 0 0 1 140 90z', kreis(98, 20, 4)],
  },
  globus: { farben: ['#e9e4f2', '#2f43a0', '#a9c4ff', '#f2708f'], pfade: [kreis(60, 45, 34), 'M60 11A15 34 0 0 0 60 79A15 34 0 0 0 60 11z', 'M0 41H120V49H0z'] },
  topf: {
    farben: ['#ffb05c', DUNKEL, HELL, '#7a1fbf'],
    pfade: ['M30 42H90V64A14 14 0 0 1 76 78H44A14 14 0 0 1 30 64Z', 'M24 32H96V39H24zM54 22H66V32H54z', 'M16 46H30V54H16zM90 46H104V54H90z'],
  },
  projektor: { farben: ['#3a2359', '#c9b3ff', '#f2708f', DUNKEL], pfade: ['M20 45L120 4V86Z', kreis(24, 45, 19), kreis(24, 45, 6)] },
  ball: { farben: ['#0f7a62', '#bfe8d6', HELL, DUNKEL], pfade: ['M57 0H63V90H57zM0 0H120V5H0zM0 85H120V90H0z', kreis(60, 45, 24), 'M60 34L70.5 41.6L66.5 54H53.5L49.5 41.6Z'] },
};

/** Andere Farbstimmungen, damit zwei Sender mit demselben Motiv verschieden aussehen */
const STIMMUNGEN: readonly Farben[] = [
  ['#2f43a0', '#a9c4ff', HELL, '#f2708f'],
  ['#f2708f', DUNKEL, HELL, '#7a1fbf'],
  ['#0f7a62', DUNKEL, '#bfe8d6', '#ffb05c'],
  ['#ffb05c', DUNKEL, HELL, '#7a1fbf'],
  ['#7a1fbf', '#e9e4f2', '#f2708f', DUNKEL],
  ['#c9b3ff', '#2f43a0', DUNKEL, HELL],
];

const THEMEN: readonly (readonly [RegExp, Name])[] = [
  [/kinder|kids|kika|animation|cartoon|toggo|nick/, 'nacht'],
  [/sport|fu(ss|ß)ball|football|soccer/, 'ball'],
  [/news|nachricht|aktuell|tagesschau|weather|wetter|business/, 'globus'],
  [/music|musik|radio|konzert|concert/, 'klang'],
  [/film|movie|kino|cinema|serie/, 'projektor'],
  [/cook|koch|food|küche/, 'topf'],
  [/travel|reise|outdoor|natur|nature|alpen/, 'berge'],
  [/talk|parlament|legislative|religio/, 'gespraech'],
];
const FREI: readonly Name[] = ['leuchtturm', 'auge', 'meer', 'klang', 'hafen', 'bruecke', 'berge', 'gespraech'];

const hell = (hex: string): boolean => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 135;
};

function streuwert(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // Nachmischen, sonst hängen die unteren Bits fast nur am letzten Buchstaben.
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

function baue(motiv: Name, farben: Farben): Senderbild {
  const [grund, ...rest] = farben;
  return { grund, schrift: hell(grund) ? DUNKEL : HELL, formen: MOTIVE[motiv].pfade.map((p, i) => [p, rest[i] ?? HELL] as const) };
}

const gemerkt = new Map<string, Senderbild>();

/** Derselbe Sendername ergibt immer dasselbe Bild; das Thema bestimmt das Motiv. */
export function senderbild({ name, group }: Pick<Channel, 'name' | 'group'>): Senderbild {
  const schluessel = `${name}|${group}`;
  const fertig = gemerkt.get(schluessel);
  if (fertig) return fertig;
  const wert = streuwert(name.trim().toLowerCase());
  const text = schluessel.toLowerCase();
  const motiv = THEMEN.find(([muster]) => muster.test(text))?.[1] ?? FREI[wert % FREI.length] ?? 'meer';
  const farben = STIMMUNGEN[Math.floor(wert / 64) % (STIMMUNGEN.length + 2)] ?? MOTIVE[motiv].farben;
  const bild = baue(motiv, farben);
  if (gemerkt.size > 2000) gemerkt.clear();
  gemerkt.set(schluessel, bild);
  return bild;
}

export const TESTBILD: Senderbild = {
  grund: '#e9e4f2',
  schrift: DUNKEL,
  formen: [
    ['M0 0H20V90H0zM40 0H60V90H40zM80 0H100V90H80z', '#2f43a0'],
    ['M20 0H40V90H20zM100 0H120V90H100z', '#f2708f'],
    [kreis(60, 45, 34), DUNKEL],
  ],
};

/** Abgedunkelte Farben des Bildes als Raumlicht. Verläufe statt blur(), das ruckelt auf dem Fire TV. */
export function raumlicht(bild: Senderbild): string {
  const dunkel = (hex: string, anteil: number): string => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((w) => Math.round(w * anteil)).join(' ')})`;
  };
  const [a, b, c] = [bild.formen[0]?.[1], bild.formen[1]?.[1], bild.formen[2]?.[1]].map((f) => f ?? bild.grund) as [string, string, string];
  return [
    `radial-gradient(ellipse 55% 70% at 12% 0%, ${dunkel(a, 0.32)}, transparent)`,
    `radial-gradient(ellipse 45% 80% at 72% 25%, ${dunkel(c, 0.36)}, transparent)`,
    `radial-gradient(ellipse 45% 45% at 90% 100%, ${dunkel(b, 0.3)}, transparent)`,
    dunkel(bild.grund, 0.3),
  ].join(', ');
}
