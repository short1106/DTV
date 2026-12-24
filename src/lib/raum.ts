export type Richtung = 'hoch' | 'runter' | 'links' | 'rechts';

export interface Rechteck {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Bewertet, wie gut `ziel` von `von` aus in einer Richtung liegt. Kleiner ist besser, null heißt: liegt nicht dort.
 * Seitlicher Versatz zählt stark, damit der Fokus in Zeile oder Spalte bleibt.
 */
export function bewerte(von: Rechteck, ziel: Rechteck, richtung: Richtung): number | null {
  const waagerecht = richtung === 'links' || richtung === 'rechts';
  const mitteVon = waagerecht ? (von.left + von.right) / 2 : (von.top + von.bottom) / 2;
  const mitteZiel = waagerecht ? (ziel.left + ziel.right) / 2 : (ziel.top + ziel.bottom) / 2;
  const vorwaerts = richtung === 'rechts' || richtung === 'runter' ? mitteZiel - mitteVon : mitteVon - mitteZiel;
  if (vorwaerts <= 1) return null;
  const luecke = {
    rechts: ziel.left - von.right,
    links: von.left - ziel.right,
    runter: ziel.top - von.bottom,
    hoch: von.top - ziel.bottom,
  }[richtung];
  const [a1, a2, b1, b2] = waagerecht
    ? [von.top, von.bottom, ziel.top, ziel.bottom]
    : [von.left, von.right, ziel.left, ziel.right];
  const ueberlappung = Math.min(a2, b2) - Math.max(a1, b1);
  // Überlappt es quer und zugleich längs, liegt es daneben und nicht in der Richtung.
  if (luecke < -Math.min(waagerecht ? von.right - von.left : von.bottom - von.top, 8) && ueberlappung <= 0) return null;
  const quer = ueberlappung > 0 ? 0 : -ueberlappung + 40;
  const versatz = Math.abs((a1 + a2) / 2 - (b1 + b2) / 2);
  return Math.max(0, luecke) + quer * 3 + versatz * 0.1;
}

const FOKUSSIERBAR = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])';
const gemerkt = new WeakMap<Element, HTMLElement>();

export function bereich(): HTMLElement {
  const dialoge = document.querySelectorAll<HTMLElement>('dialog[open]');
  return dialoge[dialoge.length - 1] ?? document.querySelector<HTMLElement>('[data-ebene="player"]') ?? document.body;
}

function sichtbar(el: HTMLElement): boolean {
  if (!el.getClientRects().length || el.tabIndex < 0) return false;
  return getComputedStyle(el).visibility !== 'hidden';
}

/** Liegt das Element im sichtbaren Ausschnitt seiner Liste? */
function imAusschnitt(el: HTMLElement, gruppe: Element): boolean {
  const a = el.getBoundingClientRect();
  const b = gruppe.getBoundingClientRect();
  return a.bottom > b.top && a.top < b.bottom && a.right > b.left && a.left < b.right;
}

const kandidaten = (wurzel: Element): HTMLElement[] => [...wurzel.querySelectorAll<HTMLElement>(FOKUSSIERBAR)].filter(sichtbar);

function bestes(von: Rechteck, liste: HTMLElement[], richtung: Richtung): HTMLElement | null {
  let sieger: HTMLElement | null = null;
  let punkte = Infinity;
  for (const el of liste) {
    const p = bewerte(von, el.getBoundingClientRect(), richtung);
    if (p !== null && p < punkte) {
      punkte = p;
      sieger = el;
    }
  }
  return sieger;
}

function fokussiere(el: HTMLElement): void {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function merkeFokus(el: Element): void {
  const gruppe = el.closest('[data-gruppe]');
  if (gruppe && el instanceof HTMLElement) gemerkt.set(gruppe, el);
}

/** Setzt den Fokus auf den Startpunkt der aktuellen Ansicht. */
export function fokusStart(): boolean {
  const wurzel = bereich();
  const inhalt = wurzel.querySelector('main:not([hidden])') ?? wurzel;
  const ziel =
    [...wurzel.querySelectorAll<HTMLElement>('[data-start]')].find(sichtbar) ?? kandidaten(inhalt)[0] ?? kandidaten(wurzel)[0];
  if (!ziel) return false;
  fokussiere(ziel);
  return true;
}

/** Bewegt den Fokus räumlich. false, wenn es in dieser Richtung nichts gibt. */
export function bewegeFokus(richtung: Richtung): boolean {
  const wurzel = bereich();
  const aktiv = document.activeElement;
  if (!(aktiv instanceof HTMLElement) || aktiv === document.body || !wurzel.contains(aktiv) || !sichtbar(aktiv)) return fokusStart();
  const von = aktiv.getBoundingClientRect();
  const gruppe = aktiv.closest('[data-gruppe]');

  // Erst in der eigenen Liste bleiben, auch wenn das Ziel noch außerhalb des Ausschnitts liegt.
  if (gruppe && wurzel.contains(gruppe)) {
    const innen = bestes(von, kandidaten(gruppe).filter((el) => el !== aktiv), richtung);
    if (innen) {
      fokussiere(innen);
      return true;
    }
  }
  const aussen = kandidaten(wurzel).filter((el) => {
    if (el === aktiv || gruppe?.contains(el)) return false;
    const g = el.closest('[data-gruppe]');
    return !g || imAusschnitt(el, g);
  });
  let ziel = bestes(von, aussen, richtung);
  if (!ziel) return false;
  // Beim Betreten einer Liste dorthin zurück, wo man zuletzt war.
  const zielGruppe = ziel.closest('[data-gruppe]');
  const vorher = zielGruppe && gemerkt.get(zielGruppe);
  const markiert = zielGruppe?.querySelector<HTMLElement>('[aria-current="true"], [aria-current="page"]');
  if (vorher && vorher.isConnected && zielGruppe.contains(vorher) && imAusschnitt(vorher, zielGruppe)) ziel = vorher;
  else if (markiert && sichtbar(markiert)) ziel = markiert;
  fokussiere(ziel);
  return true;
}
