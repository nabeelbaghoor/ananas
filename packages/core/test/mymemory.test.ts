import { afterEach, describe, expect, it, vi } from 'vitest';
import { createContext } from '../src/index.ts';
import { bestMatch, myMemoryTranslator } from '../src/translate/mymemory.ts';

const match = (segment: string, translation: string, by: string, score: number, quality: number | string) => ({
  segment,
  translation,
  match: score,
  quality,
  'created-by': by,
});

// All answers here are real ones, from 31 December 2026.
describe('bestMatch', () => {
  it('does not take the translation of a similar text', () => {
    const matches = [
      match('How to make', 'Как сделать', 'MateCat', 0.86, '74'),
      match('how to make soap', 'как сделать мыло', 'MT!', 0.85, 70),
    ];
    expect(bestMatch('how to make soap', 'ru', matches)?.text).toBe('как сделать мыло');
    expect(bestMatch('how to make soap', 'ru', matches.slice(0, 1))).toBeUndefined();
  });

  it('does not trust subtitles that nobody checked', () => {
    const subtitles = [match('زلزال', '- Aah!', 'Public_Corpora', 1, '0'), match('زلزال.', 'Gempa bumi.', 'Public_Corpora', 0.99, '0')];
    expect(bestMatch('زلزال', 'id', subtitles)).toBeUndefined();
    expect(bestMatch('زلزال', 'id', [...subtitles, match('زلزال', 'Gempa tektonik', 'Wikipedia', 0.99, '0')])?.text).toBe('Gempa tektonik');
  });

  it('prefers what several people wrote', () => {
    const matches = [
      match('soap', 'seifen', 'MateCat', 1, '74'),
      match('soap', 'Seife', 'IATE', 1, '63'),
      match('soap', 'Seife', 'MateCat', 0.98, '74'),
    ];
    expect(bestMatch('soap', 'de', matches)?.text).toBe('Seife');
  });

  it('skips a translation that is still in English', () => {
    const matches = [match('hospital', 'HOSPITAL', 'MateCat', 0.99, '74'), match('Hospital', '병원 ', 'MateCat', 0.98, '74')];
    expect(bestMatch('hospital', 'ko', matches)?.text).toBe('병원');
  });

  it('keeps signs that belong to a name', () => {
    expect(bestMatch('C#', 'es', [match('C#', 'C#', 'MT!', 0.85, 70)])?.text).toBe('C#');
    expect(bestMatch('.NET', 'es', [match('.NET', '.NET', 'MT!', 0.85, 70)])?.text).toBe('.NET');
  });
});

describe('myMemoryTranslator', () => {
  afterEach(() => void vi.useRealTimers());

  const answering = (reply: (query: string) => unknown) => {
    const asked: string[] = [];
    const fetch = (async (url: string) => {
      const query = new URL(url).searchParams.get('q') ?? '';
      asked.push(query);
      return Response.json(reply(query));
    }) as unknown as typeof globalThis.fetch;
    return { asked, ctx: createContext({ fetch }) };
  };

  it('asks once more when the memory only knows a similar text', async () => {
    const similar = match('How to make', 'Cómo hacerlo', 'MateCat', 0.86, '74');
    const { asked, ctx } = answering((query) => ({
      responseStatus: 200,
      matches: query.endsWith('.') ? [match(query, 'Cómo hacer jabón.', 'MT!', 0.85, 70), similar] : [similar],
    }));
    const [spanish] = await myMemoryTranslator.translate('how to make soap', 'en', ['es'], ctx);
    expect(spanish).toMatchObject({ lang: 'es', text: 'Cómo hacer jabón', via: 'mymemory' });
    expect(asked).toEqual(['how to make soap', 'how to make soap.']);
  });

  it('asks other languages when one is refused', async () => {
    const { asked, ctx: plain } = answering(() => ({ responseStatus: '403', matches: '' }));
    const ctx = { ...plain, memory: { get: () => undefined, set: () => {} } };
    await myMemoryTranslator.translate('tea', 'en', ['xx'], ctx);
    await myMemoryTranslator.translate('tea', 'en', ['es'], ctx);
    expect(asked).toHaveLength(2);
  });

  it.each([
    ['as it says so today', () => new Response('{"responseStatus":429,"matches":""}', { status: 429 })],
    ['with a status of 200', () => Response.json({ responseStatus: 429, quotaFinished: true, matches: [] })],
  ])('rests for a while when the day is used up, %s', async (_, reply) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let asked = 0;
    const fetch = (async () => {
      asked++;
      return reply();
    }) as unknown as typeof globalThis.fetch;
    const known = new Map([['mymemory|en|de|tea', { text: 'Tee', confidence: 0.8 }]]);
    const memory = { get: (key: string) => known.get(key), set: () => {} };
    const ctx = createContext({ fetch, memory });

    expect(await myMemoryTranslator.translate('tea', 'en', ['es'], ctx)).toEqual([]);
    expect(asked).toBe(1);
    // What it said before is still good.
    expect(await myMemoryTranslator.translate('tea', 'en', ['de', 'es'], ctx)).toMatchObject([{ lang: 'de', text: 'Tee' }]);
    expect(asked).toBe(1);

    vi.setSystemTime(Date.now() + 16 * 60 * 1000);
    await myMemoryTranslator.translate('tea', 'en', ['es'], ctx);
    expect(asked).toBe(2);
  });
});
