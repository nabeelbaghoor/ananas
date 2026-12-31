import type { LangCode, Result } from '../types.ts';
import { Questions, wordMatch } from './words.ts';

/**
 * How much a result's place in its own list says.
 *
 * This is reciprocal rank fusion: the first result of a list gets 1, the next ones a little
 * less, scaled by how much we trust the translation that found them. On its own this gives
 * "Russian #1, Chinese #1, English #1, Russian #2...", which is what Translately did in 2024.
 * It cannot tell a great answer from a bad one, because every list has a first result.
 */
const K = 10;

export function listScore(result: Pick<Result, 'rank' | 'query'>): number {
  return (result.query.confidence * (K + 1)) / (K + 1 + result.rank);
}

/** The position in the source's own list only settles near ties. */
const LIST_WEIGHT = { meaning: 0.06, words: 0.3 };
/** What it costs without a model to share no important word with the question. */
const NOTHING_IN_COMMON = 0.5;
/** What it is worth without a model to come from a source where most results fit the question. */
const GOOD_SOURCE = 0.4;
/** Several languages pointing at the same thing is a good sign. */
const AGREEMENT = { meaning: 0.004, words: 0.02 };
/**
 * What each earlier result in the same language, or from the same source, costs the next one.
 *
 * Without a model a language costs more. English is asked in more sources than any other language
 * and needs no translation, so with a low cost it takes most of the first page, and words alone
 * are a weak reason to say that it is better.
 */
const REPEAT = { meaning: { lang: 0.05, source: 0.05 }, words: { lang: 0.1, source: 0.03 } };

/**
 * Best results first, whatever language they are in.
 *
 * `similarity[i]` says how close result i is to the query in meaning (see MeaningIndex).
 * Without it, results are ranked by the words they share with the query, see wordMatch.
 * eval/README.md has the measurements.
 */
export function orderResults(results: Result[], languages: LangCode[], similarity?: number[]): Result[] {
  const mode = similarity ? 'meaning' : 'words';
  const closeness = similarity ?? byWords(results);
  const scored = results.map((result, i): Result => {
    const agreement = Math.min(result.alsoIn.length, 5) * AGREEMENT[mode];
    const base = (closeness[i] as number) + LIST_WEIGHT[mode] * listScore(result);
    return { ...result, score: base + agreement, meaning: similarity?.[i] };
  });
  const place = new Map(languages.map((lang, i) => [lang, i]));
  scored.sort((a, b) => b.score - a.score || a.rank - b.rank || (place.get(a.lang) ?? 99) - (place.get(b.lang) ?? 99));
  return balance(scored, REPEAT[mode]);
}

/** How close each result is to the question, as far as words can tell. */
function byWords(results: Result[]): number[] {
  const questions = new Questions(results.map((result) => result.query));
  const matches = results.map((result) => wordMatch(result, questions));
  // A forum for programmers has something with "soap" in it, once. Everything else it sends is about code.
  const total = new Map<string, { match: number; results: number }>();
  results.forEach(({ source }, i) => {
    const so = total.get(source) ?? { match: 0, results: 0 };
    total.set(source, { match: so.match + (matches[i] as number), results: so.results + 1 });
  });
  return results.map(({ source }, i) => {
    const { match, results: count } = total.get(source) as { match: number; results: number };
    return (matches[i] || -NOTHING_IN_COMMON) + (GOOD_SOURCE * match) / count;
  });
}

/**
 * Keep one language or one source from filling the page.
 *
 * Results are taken one at a time. Each pick makes the next one from the same language and the
 * same source slightly less attractive, so a clearly better result still wins, and equally good
 * ones take turns. Only the first page is balanced; after that the order is the plain score.
 */
export function balance(sorted: Result[], cost: { lang: number; source: number }, page = 40): Result[] {
  const waiting = [...sorted];
  const picked: Result[] = [];
  const count = new Map<string, number>();
  const seen = (key: string) => Math.min(count.get(key) ?? 0, 8);
  while (waiting.length > 0 && picked.length < page) {
    let best = 0;
    let bestValue = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < waiting.length; i++) {
      const item = waiting[i] as Result;
      if (item.score <= bestValue) break; // Sorted, and the cost is never negative: nothing better can follow.
      const value = item.score - cost.lang * seen(`lang:${item.lang}`) - cost.source * seen(`source:${item.source}`);
      if (value > bestValue) [best, bestValue] = [i, value];
    }
    const [next] = waiting.splice(best, 1) as [Result];
    picked.push(next);
    for (const key of [`lang:${next.lang}`, `source:${next.source}`]) count.set(key, (count.get(key) ?? 0) + 1);
  }
  return [...picked, ...waiting];
}
