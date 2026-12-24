import { describe, expect, it } from 'vitest';
import { parseGtx } from '../src/lib/uebersetzer/online';

describe('parseGtx', () => {
  it('setzt mehrere Segmente zusammen', () => {
    const roh = [
      [
        ['Hallo. ', 'Hello. ', null, null, 3],
        ['Wie geht es dir?', 'How are you?', null, null, 3],
      ],
      null,
      'en',
    ];
    expect(parseGtx(roh)).toBe('Hallo. Wie geht es dir?');
  });

  it('liefert leeren String bei unerwarteter Antwort', () => {
    expect(parseGtx(null)).toBe('');
    expect(parseGtx({})).toBe('');
    expect(parseGtx([null])).toBe('');
  });
});
