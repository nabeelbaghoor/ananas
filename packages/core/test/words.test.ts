import { describe, expect, it } from 'vitest';
import { importantWords, Questions, sameWord, wordMatch } from '../src/rank/words.ts';

const ask = (texts: Record<string, string>, typed = 'en') =>
  new Questions(
    Object.entries(texts).map(([lang, text]) => ({
      lang,
      text,
      via: lang === typed ? 'original' : 'mymemory',
      confidence: lang === typed ? 1 : 0.72,
    })),
  );
const page = (lang: string, title: string, snippet?: string) => ({ lang, title, snippet, alsoIn: [] });

describe('importantWords', () => {
  it.each([
    ['en', 'how do heat pumps work', ['heat', 'pumps']],
    ['en', 'why do we dream', ['dream']],
    ['de', 'Wie man Seife herstellt', ['seife']],
    ['es', 'Cómo hacer jabón', ['jabon']],
    ['es', 'Cómo preparar el té', ['te']],
    ['ru', 'как сделать мыло', ['мыло']],
    ['ar', 'كيفية صنع الصابون', ['صابون']],
    ['zh', '如何制作肥皂', ['肥皂']],
    ['ja', 'なぜ私たちは夢を見るのでしょうか', ['夢']],
    ['ja', '石けんの作り方', ['石けん']],
  ])('%s: %s', (lang, text, words) => {
    expect(importantWords(text, lang)).toEqual(words);
  });

  it('keeps small words when there is nothing else', () => {
    expect(importantWords('who are you', 'en')).toEqual(['who', 'are', 'you']);
  });
});

describe('sameWord', () => {
  it.each([
    ['dream', 'dreaming'],
    ['tomatoes', 'tomato'],
    ['мыло', 'мыла'],
    ['seife', 'kernseife'],
    ['traumen', 'traume'],
  ])('%s is %s', (a, b) => expect(sameWord(a, b)).toBe(true));

  it.each([
    ['dream', 'drum'],
    ['soap', 'so'],
    ['tea', 'team'],
    ['car', 'scar'],
  ])('%s is not %s', (a, b) => expect(sameWord(a, b)).toBe(false));
});

describe('wordMatch', () => {
  const soap = ask({ en: 'how to make soap', de: 'Wie man Seife herstellt', ja: '石けんの作り方' });

  it('is nothing for what a source returns when it has no answer', () => {
    // All three were on the first page for this question before.
    expect(wordMatch(page('en', 'Ice cream maker apologises', 'In-store shortages of ice cream'), soap)).toBe(0);
    expect(wordMatch(page('ja', '口蹄疫', '口蹄疫は、偶蹄類の家畜の病気である。'), soap)).toBe(0);
    expect(wordMatch(page('de', 'Instagram', 'Aus kleinen Momenten werden große Freundschaften.'), soap)).toBe(0);
  });

  it('likes a title that is the question more than one that only mentions it', () => {
    const dream = ask({ en: 'why do we dream' });
    const exact = wordMatch(page('en', 'Why do we dream?'), dream);
    const mention = wordMatch(page('en', 'Characteristics of the dream job of doctors in Finland'), dream);
    const below = wordMatch(page('en', 'Sleep', 'Some people dream every night.'), dream);
    expect(exact).toBe(1);
    expect(mention).toBeLessThan(exact);
    expect(below).toBeLessThan(mention);
    expect(below).toBeGreaterThan(0);
  });

  it('compares a result with the question in its own language', () => {
    expect(wordMatch(page('de', 'Seife selber machen'), soap)).toBeGreaterThan(0.7);
    expect(wordMatch(page('ja', '手作り石けんのレシピ'), soap)).toBeGreaterThan(0.7);
  });

  it('knows names that are written the same everywhere', () => {
    expect(wordMatch(page('de', 'Toyota ruft Autos zurück'), ask({ en: 'toyota', de: 'Autohersteller' }))).toBeGreaterThan(0.5);
  });

  it('counts the same article in another language', () => {
    const result = { ...page('en', 'Oneirology'), alsoIn: [{ lang: 'de', title: 'Traum', url: 'https://de.wikipedia.org/wiki/Traum' }] };
    expect(wordMatch(result, ask({ en: 'why do we dream', de: 'Warum träumen wir' }))).toBeGreaterThan(0.5);
  });
});
