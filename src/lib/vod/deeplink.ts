/**
 * Deep-Link-Dienste: große Streaming-Kataloge ohne offene Schnittstelle (teils DRM).
 * Die App listet keine einzelnen Titel, sondern verweist auf den Dienst – „öffnet extern".
 */
export interface DeeplinkDienst {
  id: string;
  name: string;
  hinweis: string;
  url: string;
  /** Kostenlos (mit Werbung) oder Abo? */
  gratis: boolean;
}

export const DEEPLINK_DIENSTE: readonly DeeplinkDienst[] = [
  { id: 'pluto', name: 'Pluto TV', hinweis: 'Kostenlose Filme & Serien mit Werbung', url: 'https://pluto.tv/de/on-demand', gratis: true },
  { id: 'joyn', name: 'Joyn', hinweis: 'Mediatheken & Gratis-Filme (teils DRM)', url: 'https://www.joyn.de/filme', gratis: true },
  { id: 'netzkino', name: 'Netzkino', hinweis: 'Kostenlose Filme mit Werbung', url: 'https://www.netzkino.de/', gratis: true },
  { id: 'rtlplus', name: 'RTL+', hinweis: 'Abo-Dienst mit DRM', url: 'https://plus.rtl.de/', gratis: false },
];
