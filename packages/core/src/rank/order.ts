import type { LangCode, Result } from '../types.ts';

/**
 * Ranking without a model: every list votes for its own results.
 *
 * This is reciprocal rank fusion. The first result of a list gets 1, the next ones a little
 * less, scaled by how much we trust the translation that found them. On its own this comes
 * close to "Russian #1, Chinese #1, English #1, Russian #2...", which is what Translately did
 * in 2024. It is a fair start, but it cannot tell a great answer from a bad one.
 */
const K = 10;

export function listScore(result: Pick<Result, 'rank' | 'query'>): number {
  return (result.query.confidence * (K + 1)) / (K + 1 + result.rank);
}

/** Next to meaning, the position in the source's own list only breaks near ties. */
const LIST_WEIGHT = 0.06;
/** Several languages pointing at the same thing is a good sign. */
const AGREEMENT = { meaning: 0.004, lists: 0.04 };
/**
 * What each earlier result in the same language, or from the same source, costs the next one.
 *
 * Without a model a language costs more. English is asked in more sources than any other language
 * and needs no translation, so with a low cost it takes the whole first page, and nothing we know
 * at that point says that it is better.
 */
const REPEAT = { meaning: { lang: 0.05, source: 0.05 }, lists: { lang: 0.15, source: 0.05 } };

/**
 * Best results first, whatever language they are in.
 *
 * `similarity[i]` says how close result i is to the query in meaning (see MeaningIndex).
 * Leave it out to rank by list position only. eval/README.md has the measurements.
 */
export function orderResults(results: Result[], languages: LangCode[], similarity?: number[]): Result[] {
  const mode = similarity ? 'meaning' : 'lists';
  const scored = results.map((result, i): Result => {
    const agreement = Math.min(result.alsoIn.length, 5) * AGREEMENT[mode];
    const base = similarity ? (similarity[i] as number) + LIST_WEIGHT * listScore(result) : listScore(result);
    return { ...result, score: base + agreement, meaning: similarity?.[i] };
  });
  const place = new Map(languages.map((lang, i) => [lang, i]));
  scored.sort((a, b) => b.score - a.score || a.rank - b.rank || (place.get(a.lang) ?? 99) - (place.get(b.lang) ?? 99));
  return balance(scored, REPEAT[mode]);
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
