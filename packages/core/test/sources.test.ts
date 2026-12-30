import { describe, expect, it } from 'vitest';
import { createContext, isKnownLanguage, SOURCES } from '../src/index.ts';

const source = (id: string) => {
  const found = SOURCES.find((item) => item.id === id);
  if (found?.mode !== 'per-language') throw new Error(`${id} is not a per-language source`);
  return found;
};

describe('sources', () => {
  it('have different ids, and only languages we know', () => {
    expect(new Set(SOURCES.map((item) => item.id)).size).toBe(SOURCES.length);
    for (const item of SOURCES)
      if (item.languages !== 'any')
        expect(
          item.languages.filter((lang) => !isKnownLanguage(lang)),
          item.id,
        ).toEqual([]);
  });

  it('Open Library gets at least three characters, also for a word like 地震', async () => {
    let asked = '';
    const ctx = createContext({
      fetch: (async (url: string) => {
        asked = new URL(url).searchParams.get('q') ?? '';
        return Response.json({ docs: [{ key: '/works/OL1W', title: '地震' }] });
      }) as typeof fetch,
    });
    const [book] = await source('open-library').search({ text: '地震', lang: 'ja', limit: 3 }, ctx);
    expect(asked).toBe('地震 language:jpn');
    expect(book?.url).toBe('https://openlibrary.org/works/OL1W');
  });
});
