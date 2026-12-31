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

  it('do not read a language from the names of authors', async () => {
    const answer = (body: unknown) => createContext({ fetch: (async () => Response.json(body)) as unknown as typeof fetch });
    const title = 'Utility over novelty: what drives the purchase of an e-scooter';
    const authorString = 'Kırçova İ, Sağlam MH, Enginkaya E, Konuk A.';
    const [paper] = await source('europe-pmc').search(
      { text: 'scooter', lang: 'de', limit: 3 },
      answer({ resultList: { result: [{ title, authorString, source: 'MED', id: '1' }] } }),
    );
    expect(paper?.lang).toBe('en');
    const [book] = await source('open-library').search(
      { text: 'Istanbul', lang: 'es', limit: 3 },
      answer({ docs: [{ key: '/works/OL2W', title: 'Estambul: ciudad y recuerdos', author_name: ['Ayşe Çağlar'] }] }),
    );
    expect(book?.lang).toBe('es');
  });
});
