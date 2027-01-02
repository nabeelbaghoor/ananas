import { describe, expect, it } from 'vitest';
import { newestPerLanguage } from '../src/index.ts';

const outlet = (name: string, country: string) => ({ name, country, homepage: `https://${name}.example` });

describe('newestPerLanguage', () => {
  it('takes one headline per language, from a local newspaper when there is one', () => {
    const small = newestPerLanguage({
      built: 'today',
      outlets: [outlet('unused', 'DE'), outlet('bbc', 'GB'), outlet('express', 'PK'), outlet('hani', 'KR')],
      // Newest first, the way the index is built.
      headlines: [
        { t: 'Urdu from London', u: 'https://a', s: 'A summary', l: 'ur', o: 1, d: 50 },
        { t: 'Swahili from London', u: 'https://b', l: 'sw', o: 1, d: 40 },
        { t: 'Korean', u: 'https://c', s: 'A summary', l: 'ko', o: 3, d: 30 },
        { t: 'Urdu from Pakistan', u: 'https://d', l: 'ur', o: 2, d: 20 },
        { t: 'Older Korean', u: 'https://e', l: 'ko', o: 3, d: 10 },
      ],
    });
    const shown = small.headlines.map((item) => [item.t, small.outlets[item.o]?.name]);
    expect(shown).toEqual([
      ['Swahili from London', 'bbc'],
      ['Korean', 'hani'],
      ['Urdu from Pakistan', 'express'],
    ]);
    // It is the first thing a visitor downloads, so it carries nothing that is not shown.
    expect(small.outlets).toHaveLength(3);
    expect(JSON.stringify(small)).not.toContain('summary');
  });
});
