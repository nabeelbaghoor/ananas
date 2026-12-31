import { canonicalUrl, fold } from '../text.ts';
import type { LangCode, Result } from '../types.ts';

/**
 * Fold results that are the same thing into one: the same address found twice, the same headline
 * posted twice, or the same concept (a Wikidata item, an app) in several languages. The copy a reader is most likely to
 * want stays on top and the rest is listed under "also in".
 */
export function mergeResults(results: Result[], readerLang: LangCode): Result[] {
  const groups = new Map<string, Result[]>();
  const keyOf = new Map<string, string>();
  for (const result of results) {
    const page = `url:${canonicalUrl(result.url)}`;
    const concept = result.concept ? `${result.source}:${result.concept}` : undefined;
    // The same whole sentence twice in one source is a repost, not a second answer.
    const words = fold(result.title);
    const title = words.length > 20 || words.split(' ').length > 3 ? `title:${result.source}:${words}` : undefined;
    const names = [page, concept, title].filter((name) => name !== undefined);
    const key = names.map((name) => keyOf.get(name)).find((known) => known !== undefined) ?? concept ?? page;
    for (const name of names) keyOf.set(name, key);
    const group = groups.get(key);
    if (group) group.push(result);
    else groups.set(key, [result]);
  }

  return [...groups.values()].map((group) => {
    const main = group.find((result) => result.lang === readerLang) ?? (group[0] as Result);
    const seen = new Set([canonicalUrl(main.url)]);
    const alsoIn: Result['alsoIn'] = [];
    for (const { lang, title, url } of group) {
      const page = canonicalUrl(url);
      if (seen.has(page)) continue;
      seen.add(page);
      alsoIn.push({ lang, title, url });
    }
    return { ...main, rank: Math.min(...group.map((result) => result.rank)), alsoIn };
  });
}
