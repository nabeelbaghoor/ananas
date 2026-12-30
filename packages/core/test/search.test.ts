import { describe, expect, it, vi } from 'vitest';
import { createContext, type PerLanguageSource, type SearchEvent, search, type Translator, translateQuery } from '../src/index.ts';

const dictionary: Translator = {
  id: 'dictionary',
  translate: async (_text, _from, to) =>
    to.filter((lang) => lang === 'ko').map((lang) => ({ lang, text: '차', via: 'dictionary', confidence: 1 })),
};
const echo: PerLanguageSource = {
  id: 'echo',
  name: 'Echo',
  kind: 'web',
  homepage: 'https://example.com',
  languages: 'any',
  mode: 'per-language',
  search: async ({ text, lang }) => [
    { title: `${text} (${lang})`, url: `https://${lang}.example.com/` },
    { title: 'bad link', url: 'javascript:alert(1)' },
  ],
};

describe('search', () => {
  it('searches every language with the query in that language', async () => {
    const events: SearchEvent['type'][] = [];
    const response = await search(
      { query: ' tea ', languages: ['en', 'ko'] },
      { sources: [echo], translators: [dictionary], onEvent: (event) => events.push(event.type) },
    );
    expect(response.from).toBe('en');
    expect(response.results.map((result) => result.title).sort()).toEqual(['tea (en)', '차 (ko)']);
    expect(events).toEqual(['translations', 'results', 'results', 'done']);
  });

  it('keeps going when a source is down, and says so', async () => {
    const broken: PerLanguageSource = {
      ...echo,
      id: 'broken',
      search: async () => {
        throw new Error('down');
      },
    };
    const response = await search({ query: 'tea', languages: ['en'] }, { sources: [broken, echo], translators: [] });
    expect(response.results).toHaveLength(1);
    expect(response.failures).toEqual([{ source: 'broken', lang: 'en', message: 'down' }]);
  });

  it('only uses sources that need a server when there is one', async () => {
    const needy = { ...echo, needsServer: true };
    expect((await search({ query: 'tea', languages: ['en'] }, { sources: [needy], translators: [] })).results).toHaveLength(0);
    const withServer = await search({ query: 'tea', languages: ['en'] }, { sources: [needy], translators: [], server: 'http://localhost' });
    expect(withServer.results).toHaveLength(1);
  });

  it('does nothing for an empty query', async () => {
    expect((await search({ query: '  ', languages: [] }, { sources: [echo], translators: [] })).results).toEqual([]);
  });
});

describe('translateQuery', () => {
  const ctx = createContext({});
  it('falls back to the original words, with little confidence', async () => {
    const [, , fr] = await translateQuery('tea', 'en', ['en', 'ko', 'fr'], [dictionary], ctx);
    expect(fr).toEqual({ lang: 'fr', text: 'tea', via: 'original', confidence: 0.3 });
  });

  it('moves on when a translator never answers', async () => {
    vi.useFakeTimers();
    const silent: Translator = { id: 'silent', translate: () => new Promise(() => {}) };
    const answer = translateQuery('tea', 'en', ['ko'], [silent, dictionary], ctx);
    await vi.advanceTimersByTimeAsync(8000);
    expect((await answer)[0]?.text).toBe('차');
    vi.useRealTimers();
  });
});

describe('fetchJson', () => {
  it('sends at most four requests to one host at a time', async () => {
    let running = 0;
    let most = 0;
    const slow = async () => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return Response.json({});
    };
    const ctx = createContext({ fetch: slow as typeof fetch });
    await Promise.all(Array.from({ length: 12 }, (_, i) => ctx.fetchJson(`https://example.com/${i}`)));
    expect(most).toBe(4);
  });
});
