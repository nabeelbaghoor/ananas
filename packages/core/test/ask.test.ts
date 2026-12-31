import { describe, expect, it } from 'vitest';
import {
  type AskEvent,
  ask,
  type ChatMessage,
  cite,
  type Embedder,
  type PerLanguageSource,
  paragraphs,
  planWithoutModel,
  type Reference,
  readPlan,
  readTranslations,
  splitSentences,
  stuckAt,
  type Translator,
  tidyAnswer,
  type Writer,
} from '../src/index.ts';

const SEA = 'The sea is salty because rivers carry dissolved salt from rocks into it, and the salt stays when the water evaporates.';
const MEER = 'Das Meer ist salzig, weil Flüsse gelöste Salze aus dem Gestein hineintragen und das Wasser wieder verdunstet.';

/** One article about the sea, in two languages. */
const articles: PerLanguageSource = {
  id: 'wikipedia',
  name: 'Wikipedia',
  kind: 'reference',
  homepage: 'https://wikipedia.org',
  languages: 'any',
  mode: 'per-language',
  search: async ({ lang }) => [
    { title: lang === 'de' ? 'Meer' : 'Sea', url: `https://${lang}.wikipedia.org/wiki/Sea`, snippet: 'salt water' },
  ],
};
const dictionary: Translator = {
  id: 'dictionary',
  translate: async (_text, _from, to) =>
    to.filter((lang) => lang === 'de').map((lang) => ({ lang, text: 'Salziges Meer', via: 'dictionary', confidence: 1 })),
};
const wikipedia = (async (url: string) => {
  const extract = `${String(url).includes('//de.') ? MEER : SEA}\n== See also ==\nShort line.`;
  return new Response(JSON.stringify({ query: { pages: [{ extract }] } }));
}) as typeof fetch;
/** Texts are alike when they are both about salt, or both not. */
const embedder: Embedder = {
  id: 'test',
  embed: async (texts) => texts.map((text) => Float32Array.from(/salt|salz/i.test(text) ? [1, 0] : [0, 1])),
};
function writer(plan: string, answer: string) {
  const asked: ChatMessage[][] = [];
  const fake: Writer = {
    id: 'test',
    write: async (messages, options) => {
      asked.push(messages);
      const text = messages[0]?.content.includes('encyclopedia') ? plan : answer;
      options?.onText?.(text);
      return text;
    },
  };
  return { fake, asked };
}
const base = { sources: [articles], translators: [dictionary], fetch: wikipedia };

describe('ask', () => {
  it('looks up, reads, writes and shows where each statement comes from', async () => {
    const { fake, asked } = writer(
      'title: Sea\nsearch: why sea salty',
      'Rivers carry salt into the sea all the time. Whales like to sing there all day.',
    );
    const events: AskEvent['type'][] = [];
    const response = await ask(
      { question: 'Why is the sea salty?', languages: ['en', 'de'] },
      { ...base, writer: fake, embedder, onEvent: (event) => events.push(event.type) },
    );
    expect(response.plan).toEqual({ titles: ['Sea'], words: 'why sea salty' });
    expect(response.references.map(({ result }) => result.lang).sort()).toEqual(['de', 'en']);
    expect(asked.at(-1)?.at(-1)?.content).toContain(MEER);
    expect(response.text).toBe('Rivers carry salt into the sea all the time.[1][2] Whales like to sing there all day.');
    expect([...new Set(events)]).toEqual(['plan', 'translations', 'reading', 'references', 'text']);
  });

  it('does not search when there is nothing to look up', async () => {
    const { fake } = writer('look up: no', 'Hello!');
    const response = await ask({ question: 'Hi there', languages: ['en', 'de'] }, { ...base, writer: fake, embedder });
    expect(response).toMatchObject({ plan: { titles: [] }, references: [], text: 'Hello!' });
  });

  it('gives the passages when there is no model', async () => {
    const response = await ask({ question: 'Why is the sea salty?', languages: ['en', 'de'] }, base);
    expect(response.text).toBe('');
    expect(response.references[0]).toMatchObject({ text: SEA, result: { lang: 'en' } });
  });

  it('stops when it is told to', async () => {
    const signal = AbortSignal.abort();
    await expect(ask({ question: 'Why is the sea salty?', languages: ['en'] }, { ...base, signal })).rejects.toThrow();
  });
});

describe('what to look up', () => {
  it('reads what the model wrote', () => {
    expect(readPlan('look up: yes\ntitle: Green tea\ntitle: Coffee\nsearch: green tea or coffee')).toEqual({
      titles: ['Green tea', 'Coffee'],
      words: 'green tea or coffee',
    });
    expect(readPlan('Title: "Mount Fuji".')).toEqual({ titles: ['Mount Fuji'] });
    expect(readPlan('look up: no')).toEqual({ titles: [] });
    expect(readPlan('I think you should search for tea')).toBeUndefined();
  });

  it('takes the important words when there is no model, as they were typed', () => {
    expect(planWithoutModel('¿Por qué es salado el mar?', 'es').titles).toEqual(['salado mar']);
    expect(planWithoutModel('Wie kommt der Käse nach Köln?', 'de').titles[0]).toContain('Käse');
    expect(planWithoutModel('tea', 'en').titles).toEqual(['tea']);
  });

  it('leaves out translations that went wrong', () => {
    const written = 'de: Wärmepumpe\nko: heat pump\nru: 热泵\nes: Heat pump\nja: ヒートポンプ\nja: twice\nfr: pompe à chaleur';
    const found = readTranslations(written, ['de', 'ko', 'ru', 'es', 'ja'], 'heat pump');
    expect(found.map(({ lang, text }) => [lang, text])).toEqual([
      ['de', 'Wärmepumpe'],
      ['ja', 'ヒートポンプ'],
    ]);
  });
});

describe('the answer', () => {
  it('keeps only paragraphs that can be read', () => {
    expect(paragraphs(`== Salt ==\n${SEA}\nToo short.\n{\\displaystyle x}${SEA}`)).toEqual([SEA]);
  });

  it('can be put together again from its sentences', () => {
    const text = '1. First point here.\n2. The second one. It has two sentences.\n\n富士山は高い。とても有名です。';
    expect(splitSentences(text).join('')).toBe(text);
  });

  it('gets no number for a year that is not in the source', async () => {
    const reference = { result: { title: 'Salt' }, text: 'Salt was taxed in 1930.', score: 1 } as Reference;
    const same = await cite('People paid a tax on salt in 1930.', [reference], embedder);
    expect(same).toBe('People paid a tax on salt in 1930.[1]');
    const half: Embedder = { id: 'half', embed: async (texts) => texts.map((_, i) => Float32Array.from(i === 0 ? [1, 0] : [0.55, 0.83])) };
    expect(await cite('People paid a tax on salt in 1931.', [reference], half)).toBe('People paid a tax on salt in 1931.');
  });

  it('loses the numbers and thoughts that the model made up', () => {
    expect(tidyAnswer('<think>\n\n</think>\n\nTea is old [1, 2]. Very old [7].')).toBe('Tea is old. Very old.');
  });

  it('is cut where the model starts to repeat itself', () => {
    const start = 'Tea is a drink. ';
    const stuck = start + 'It is hot and it is good. '.repeat(5);
    expect(stuck.slice(0, stuckAt(stuck))).toBe(`${start}It is hot and it is good. `);
    expect(stuckAt(`${SEA}\n\nMore.\n\n${SEA}\nAnd`)).toBe(SEA.length + 9);
    expect(stuckAt(SEA)).toBeUndefined();
  });
});
