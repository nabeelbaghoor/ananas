import { describe, expect, it } from 'vitest';
import { type Embedder, MeaningIndex, mergeResults, needsPlainEngine, orderResults, type Result } from '../src/index.ts';

let next = 0;
function result(part: Partial<Result>): Result {
  const id = `r${next++}`;
  const lang = part.lang ?? 'en';
  return {
    id,
    title: id,
    url: `https://example.com/${id}`,
    lang,
    kind: 'web',
    source: 'test',
    rank: 0,
    query: { lang, text: 'q', via: 'original', confidence: 1 },
    alsoIn: [],
    score: 0,
    ...part,
  };
}

describe('mergeResults', () => {
  it('folds the same concept in several languages into one, in the language of the reader', () => {
    const [only, ...rest] = mergeResults(
      [
        result({ lang: 'ko', title: '파인애플', concept: 'Q10817602', rank: 3 }),
        result({ lang: 'ur', title: 'انناس', concept: 'Q10817602', rank: 0 }),
        result({ lang: 'ja', title: 'パイナップル', concept: 'Q10817602', rank: 1 }),
      ],
      'ur',
    );
    expect(rest).toEqual([]);
    expect(only?.title).toBe('انناس');
    expect(only?.rank).toBe(0);
    expect(only?.alsoIn.map((item) => item.lang)).toEqual(['ko', 'ja']);
  });

  it('folds a question that was posted twice in one place', () => {
    const post = { title: 'Why is the sky blue?', source: 'hacker-news' };
    expect(mergeResults([result(post), result(post), result({ ...post, source: 'web' })], 'en')).toHaveLength(2);
  });

  it('keeps different pages apart', () => {
    expect(mergeResults([result({}), result({})], 'en')).toHaveLength(2);
  });
});

describe('orderResults', () => {
  it('without a model, languages take turns', () => {
    const results = ['en', 'ko', 'ru'].flatMap((lang) => [0, 1].map((rank) => result({ lang, rank, source: lang })));
    expect(orderResults(results, ['en', 'ko', 'ru']).map((item) => item.lang)).toEqual(['en', 'ko', 'ru', 'en', 'ko', 'ru']);
  });

  it('trusts results of a doubtful translation less', () => {
    const sure = result({ lang: 'en', rank: 1 });
    const doubtful = result({ lang: 'ko', rank: 0, query: { lang: 'ko', text: 'q', via: 'original', confidence: 0.3 } });
    expect(orderResults([doubtful, sure], ['ko', 'en'])[0]).toMatchObject({ lang: 'en' });
  });

  it('without a model, a language with many sources does not fill the page', () => {
    // English is asked in seven sources, and nobody had to translate the query.
    const english = Array.from({ length: 7 }, (_, i) => result({ lang: 'en', source: `source ${i}` }));
    const others = ['de', 'ko', 'es'].map((lang) =>
      result({ lang, source: 'wikipedia', query: { lang, text: 'q', via: 'mymemory', confidence: 0.75 } }),
    );
    const top = orderResults([...english, ...others], ['en', 'de', 'ko', 'es']).slice(0, 6);
    expect(new Set(top.map((item) => item.lang))).toEqual(new Set(['en', 'de', 'ko', 'es']));
    expect(top[0]?.lang).toBe('en');
  });

  describe('without a model', () => {
    const soap = {
      en: { lang: 'en', text: 'how to make soap', via: 'original', confidence: 1 },
      de: { lang: 'de', text: 'Wie man Seife herstellt', via: 'mymemory', confidence: 0.72 },
    };

    it('puts an answer before what a source returns when it has none', () => {
      const ordered = orderResults(
        [
          result({ title: 'Tyler Perry', source: 'wikipedia', query: soap.en }),
          result({ title: 'Ice cream maker apologises', source: 'news', query: soap.en }),
          result({ title: 'Seife selber machen', lang: 'de', source: 'web', rank: 8, query: soap.de }),
        ],
        ['en', 'de'],
      );
      expect(ordered[0]?.title).toBe('Seife selber machen');
    });

    it('trusts a source where most results fit more than one lucky hit', () => {
      const code = ['Soap client in PHP', 'Undefined is not a function', 'How to exit vim', 'Center a div'].map((title, rank) =>
        result({ title, rank, source: 'code', query: soap.en }),
      );
      const books = ['Soap for beginners', 'Natural soap', 'The soap book'].map((title, rank) =>
        result({ title, rank, source: 'books', query: soap.en }),
      );
      expect(orderResults([...code, ...books], ['en'])[0]?.source).toBe('books');
    });
  });

  it('with a model, the best meaning wins whatever the language', () => {
    const junk = Array.from({ length: 5 }, (_, rank) => result({ lang: 'en', rank }));
    const answer = result({ lang: 'fa', rank: 4 });
    const ordered = orderResults([...junk, answer], ['en', 'fa'], [0.2, 0.2, 0.2, 0.2, 0.2, 0.9]);
    expect(ordered[0]?.lang).toBe('fa');
  });

  it('loses nothing', () => {
    const results = Array.from({ length: 90 }, (_, i) => result({ lang: i % 2 ? 'en' : 'ar', rank: i }));
    expect(new Set(orderResults(results, ['en']).map((item) => item.id)).size).toBe(90);
  });
});

describe('MeaningIndex', () => {
  it('asks the model about every text only once', async () => {
    const asked: string[] = [];
    const embedder: Embedder = {
      id: 'fake',
      embed: async (texts) => {
        asked.push(...texts);
        return texts.map((text) => new Float32Array(text.includes('tea') ? [1, 0] : [0, 1]));
      },
    };
    const index = new MeaningIndex(embedder);
    const results = [result({ title: 'tea' }), result({ title: 'rocks' })];
    const translations = [{ lang: 'en', text: 'tea', via: 'original', confidence: 1 }];
    const first = await index.similarities('tea', translations, results);
    const before = asked.length;
    await index.similarities('tea', translations, results);
    expect(first[0]).toBeGreaterThan(first[1] as number);
    expect(asked).toHaveLength(before);
  });
});

describe('needsPlainEngine', () => {
  const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const android = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)';

  it.each([
    ['Safari on an iPhone', `${iPhone} Version/27.0 Mobile/15E148 Safari/604.1`, true],
    ['Chrome on an iPhone', `${iPhone} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, true],
    ['Firefox on an iPhone', `${iPhone} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`, true],
    [
      'Safari on a Mac',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15',
      true,
    ],
    ['Chrome on Android', `${android} Chrome/143.0.0.0 Mobile Safari/537.36`, false],
    ['Samsung Internet', `${android} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`, false],
    ['Firefox on Android', 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', false],
  ])('%s', (_name, userAgent, plain) => {
    expect(needsPlainEngine(userAgent)).toBe(plain);
  });
});
