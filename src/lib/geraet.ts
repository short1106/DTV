import type { TvModus } from '../types';

const istFireTv = /\bAFT[A-Z0-9]+\b/.test(navigator.userAgent);

export function istTv(modus: TvModus): boolean {
  if (new URLSearchParams(location.search).get('tv') === '1') return true;
  if (modus !== 'auto') return modus === 'an';
  return istFireTv || matchMedia('(any-pointer: none)').matches;
}
