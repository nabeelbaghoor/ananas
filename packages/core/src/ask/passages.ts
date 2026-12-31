import { withParams } from '../http.ts';
import { MeaningIndex } from '../rank/embed.ts';
import { Questions, wordMatch } from '../rank/words.ts';
import { fold, shorten } from '../text.ts';
import type { Context, Embedder, LangCode, Result, Translation } from '../types.ts';
import type { Reference } from './types.ts';

/** How much is read. */
export interface Effort {
  /** Reading more than this takes longer and hardly changes the answer. */
  articles: number;
  /** Long articles are thinned out to this many. */
  paragraphsPerPage: number;
  /** How much of a page is kept, in letters of the Latin alphabet. At least one paragraph always is. */
  lettersPerPage: number;
}
/** A model can take in a lot. For people one good paragraph of every page is better, and it comes sooner. */
export const FOR_A_MODEL: Effort = { articles: 10, paragraphsPerPage: 30, lettersPerPage: 900 };
export const FOR_PEOPLE: Effort = { articles: 8, paragraphsPerPage: 12, lettersPerPage: 0 };
const MOST_VERSIONS = 5;
const SHORTEST = 60;
const LONGEST = 520;

const MOST_PAGES = 6;

/** A paragraph this much worse than the best one is not worth reading. */
const DROP = { meaning: 0.2, words: 0.45 };
/** A single sentence can sound just like the question and still say nothing. What a very short paragraph costs. */
const TOO_SHORT = { size: 220, cost: 0.12 };
/** Below this a paragraph is about something else, even when it is the best there is. */
const FLOOR = { meaning: 0.35, words: 0.15 };
/** What it is worth when a paragraph has the very words of the question. Only one language can have those, the one people can read. */
const OWN_WORDS = 0.35;
/** What each earlier page in the same language, or about the same thing, costs the next one, so that one does not tell the whole story. */
const REPEAT = { lang: 0.04, about: 0.03 };

export interface Scored {
  result: Result;
  text: string;
  /** Place on the page. The first paragraph of an article says what the thing is. */
  place: number;
  score: number;
  /** What we looked up when we found it. */
  about: string;
}

/**
 * The pages worth opening. Only Wikipedia lets other sites read whole articles; of the rest we have
 * what the source sent. The article about the thing itself is read in several languages, because
 * the German one often knows what the English one does not.
 */
export function articlesToRead(results: Result[], lang: LangCode, most: number): Result[] {
  const articles = results.filter((result) => result.source === 'wikipedia');
  const [main] = [...articles].sort((a, b) => b.alsoIn.length - a.alsoIn.length);
  const versions = main ? main.alsoIn.map((other): Result => ({ ...main, ...other, id: `wikipedia:${other.url}`, alsoIn: [] })) : [];
  versions.sort((a, b) => Number(b.lang === lang) - Number(a.lang === lang));
  return [...(main ? [main] : []), ...versions.slice(0, MOST_VERSIONS), ...articles.filter((result) => result !== main)].slice(0, most);
}

export async function readArticle(result: Result, ctx: Context): Promise<string[]> {
  const address = new URL(result.url);
  const url = withParams(`https://${address.host}/w/api.php`, {
    action: 'query',
    prop: 'extracts',
    explaintext: 1,
    titles: decodeURIComponent(address.pathname.replace(/^\/wiki\//, '')).replaceAll('_', ' '),
    redirects: 1,
    format: 'json',
    formatversion: 2,
    origin: '*',
  });
  const data = await ctx.fetchJson<{ query?: { pages?: { extract?: string }[] } }>(url);
  return paragraphs(data.query?.pages?.[0]?.extract ?? '');
}

/** The readable paragraphs of an article. Headings, tables and formulas are left out. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => size(line) >= SHORTEST && !line.startsWith('==') && !/\\displaystyle|\{\{|\|\}/.test(line))
    .map((line) => shorten(line, Math.round(LONGEST * (line.length / size(line)))));
}

/** Length as the model feels it. One Chinese letter is a whole word, and most alphabets cost more than the Latin one. */
export function size(text: string): number {
  let total = 0;
  for (const letter of text)
    total += /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(letter) ? 3 : letter > '\u024f' ? 1.6 : 1;
  return total;
}

/** The question itself is the best thing to compare a page in its own language with. */
export const withQuestion = (found: Translation[], question: Translation) => [
  ...found.filter((item) => item.lang !== question.lang),
  question,
];

/** Scores every paragraph of every page against the question: by meaning, or by words when there is no model for that. */
export async function scoreParagraphs(
  question: Translation,
  found: Translation[],
  pages: { result: Result; paragraphs: string[] }[],
  embedder: Embedder | undefined,
  about: string,
  perPage: number,
): Promise<Scored[]> {
  const questions = new Questions(found);
  const own = new Questions([question]);
  const trust = new Map(found.map((item) => [item.lang, item.confidence]));
  const byWords = (result: Result, text: string) => {
    const { title, lang } = result;
    const score = wordMatch({ title, snippet: text, lang, alsoIn: [] }, questions) * (trust.get(lang) ?? 1);
    return score + (lang === question.lang ? OWN_WORDS * wordMatch({ title: text, lang, alsoIn: [] }, own) : 0);
  };
  const items = pages.flatMap(({ result, paragraphs }) => {
    const all = paragraphs.map((text, place) => ({ result, text, place, about, score: byWords(result, text) }));
    if (all.length <= perPage) return all;
    // Long articles are thinned out by their words first, because comparing meanings takes time.
    const [first, ...rest] = all as [Scored, ...Scored[]];
    return [first, ...rest.sort((a, b) => b.score - a.score || a.place - b.place).slice(0, perPage - 1)];
  });
  const fair = (score: number, text: string) => score - TOO_SHORT.cost * Math.max(0, 1 - size(text) / TOO_SHORT.size);
  if (!embedder) return items.map((item) => ({ ...item, score: fair(item.score, item.text) }));
  const similar = await new MeaningIndex(embedder).similarities(
    question.text,
    withQuestion(found, question),
    items.map(({ result, text }) => ({ title: result.title, snippet: text, lang: result.lang })),
  );
  return items.map((item, i) => ({ ...item, score: fair(similar[i] as number, item.text) }));
}

/** The best paragraphs, put together by page. A page is only worth its best paragraph. */
export function pickReferences(scored: Scored[], mode: 'meaning' | 'words', lettersPerPage: number): Reference[] {
  const best = Math.max(0, ...scored.map((item) => item.score));
  const enough = Math.max(best - DROP[mode], FLOOR[mode]);
  const byPage = new Map<string, Scored[]>();
  const seen = new Set<string>();
  for (const item of scored.filter((one) => one.score >= enough).sort((a, b) => b.score - a.score)) {
    const text = fold(item.text);
    if (seen.has(text)) continue; // News agencies: the same words under many addresses.
    seen.add(text);
    byPage.set(item.result.id, [...(byPage.get(item.result.id) ?? []), item]);
  }
  const waiting = [...byPage.values()];
  const picked: Reference[] = [];
  const count = new Map<string, number>();
  const seenBefore = (key: string) => count.get(key) ?? 0;
  while (waiting.length > 0 && picked.length < MOST_PAGES) {
    const value = ([first]: Scored[]) => {
      const { score, result, about } = first as Scored;
      return score - REPEAT.lang * seenBefore(`lang:${result.lang}`) - REPEAT.about * seenBefore(`about:${about}`);
    };
    const at = waiting.reduce((top, page, i) => (value(page) > value(waiting[top] as Scored[]) ? i : top), 0);
    const [page] = waiting.splice(at, 1) as [Scored[]];
    const { result, about } = page[0] as Scored;
    for (const key of [`lang:${result.lang}`, `about:${about}`]) count.set(key, seenBefore(key) + 1);
    picked.push({ result, text: joinParagraphs(page, lettersPerPage), score: (page[0] as Scored).score });
  }
  return picked;
}

function joinParagraphs(page: Scored[], most: number): string {
  const chosen: Scored[] = [];
  let used = 0;
  for (const item of page) {
    if (chosen.length > 0 && used + size(item.text) > most) break;
    chosen.push(item);
    used += size(item.text);
  }
  return chosen
    .sort((a, b) => a.place - b.place)
    .map((item) => item.text)
    .join('\n');
}
