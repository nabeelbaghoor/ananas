import { afterEach, describe, expect, it, vi } from 'vitest';
import { createContext, myMemoryTranslator, type TranslationMemory, untranslated, wikipediaTranslator } from '../src/index.ts';

function remembering(reply: (url: URL) => unknown) {
  const asked: URL[] = [];
  const saved = new Map<string, ReturnType<TranslationMemory['get']>>();
  const memory: TranslationMemory = { get: (key) => saved.get(key), set: (key, known) => void saved.set(key, known) };
  const fetch = (async (url: string) => {
    asked.push(new URL(url));
    return Response.json(reply(new URL(url)));
  }) as unknown as typeof globalThis.fetch;
  return { asked, ctx: createContext({ fetch, memory }) };
}
const machine = (segment: string, translation: string) => ({ segment, translation, match: 0.85, quality: 70, 'created-by': 'MT!' });

describe('remembering translations', () => {
  afterEach(() => void vi.useRealTimers());

  it('does not ask MyMemory twice, and asks only for a language that is new', async () => {
    const { asked, ctx } = remembering((url) => ({
      responseStatus: 200,
      matches: [machine('how to make soap', url.searchParams.get('langpair') === 'en|es' ? 'cómo hacer jabón' : 'как сделать мыло')],
    }));
    const first = await myMemoryTranslator.translate('how to make soap', 'en', ['es'], ctx);
    expect(await myMemoryTranslator.translate('how to make soap', 'en', ['es'], ctx)).toEqual(first);
    expect(asked).toHaveLength(1);
    const both = await myMemoryTranslator.translate('how to make soap', 'en', ['es', 'ru'], ctx);
    expect(both.map((item) => item.lang)).toEqual(['es', 'ru']);
    expect(asked).toHaveLength(2);
  });

  it('remembers that MyMemory does not know, but not that the day was used up', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let usedUp = true;
    const { asked, ctx } = remembering(() =>
      usedUp ? { responseStatus: 429, quotaFinished: true, matches: [] } : { responseStatus: 200, matches: [] },
    );
    await myMemoryTranslator.translate('tea', 'en', ['es'], ctx);
    usedUp = false;
    vi.setSystemTime(Date.now() + 16 * 60 * 1000);
    await myMemoryTranslator.translate('tea', 'en', ['es'], ctx);
    expect(asked).toHaveLength(3); // once while used up, then "tea" and "tea."
    await myMemoryTranslator.translate('tea', 'en', ['es'], ctx);
    expect(asked).toHaveLength(3);
  });

  it('asks Wikipedia once, also when it has no article', async () => {
    const page = { title: 'Heat pump', langlinks: [{ lang: 'de', title: 'Wärmepumpe' }] };
    const { asked, ctx } = remembering((url) => ({ query: url.searchParams.get('gsrsearch') === 'heat pump' ? { pages: [page] } : {} }));
    for (let i = 0; i < 2; i++) {
      const found = await wikipediaTranslator.translate('heat pump', 'en', ['de', 'ur'], ctx);
      expect(found).toEqual([{ lang: 'de', text: 'Wärmepumpe', via: 'wikipedia', confidence: 1 }]);
      expect(await wikipediaTranslator.translate('why is the sky so blue', 'en', ['de'], ctx)).toEqual([]);
    }
    expect(asked).toHaveLength(2);
  });
});

describe('untranslated', () => {
  it('names the languages that were searched with the words as typed', () => {
    const original = { text: 'tea', via: 'original' };
    expect(
      untranslated([
        { lang: 'en', confidence: 1, ...original },
        { lang: 'ko', confidence: 0.3, ...original },
        { lang: 'de', confidence: 0.8, text: 'Tee', via: 'mymemory' },
      ]),
    ).toEqual(['ko']);
  });
});
