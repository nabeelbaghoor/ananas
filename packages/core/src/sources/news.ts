import { fold } from '../text.ts';
import type { Context, PerLanguageSource, RawResult } from '../types.ts';

/** One headline in the news index. Short keys keep the file small. */
export interface Headline {
  /** title */ t: string;
  /** url */ u: string;
  /** summary */ s?: string;
  /** language */ l: string;
  /** index into `outlets` */ o: number;
  /** publication time, in minutes since 1970 */ d: number;
}

export interface NewsIndex {
  built: string;
  outlets: { name: string; country: string; homepage: string }[];
  headlines: Headline[];
}

/**
 * The newest headline in each language, from a newspaper that is really from there if we have one.
 * The BBC writes in many languages, but its Urdu page is still London looking at Pakistan.
 */
export function newestPerLanguage({ built, headlines, outlets }: NewsIndex): NewsIndex {
  const fromAbroad = (item: Headline) => item.l !== 'en' && ['GB', 'US'].includes(outlets[item.o]?.country ?? '');
  const newest = new Map<string, Headline>();
  for (const item of headlines) {
    const have = newest.get(item.l);
    if (!have || (fromAbroad(have) && !fromAbroad(item))) newest.set(item.l, item);
  }
  const chosen = [...newest.values()].sort((a, b) => b.d - a.d);
  const used = [...new Set(chosen.map((item) => item.o))];
  return {
    built,
    outlets: used.flatMap((index) => outlets[index] ?? []),
    headlines: chosen.map(({ s: _, ...item }) => ({ ...item, o: used.indexOf(item.o) })),
  };
}

let loaded: { url: string; index: Promise<NewsIndex> } | undefined;

export function loadNews(ctx: Context): Promise<NewsIndex> {
  const url = `${ctx.dataUrl ?? ''}news.json`;
  if (loaded?.url !== url) {
    const index = ctx.fetchJson<NewsIndex>(url);
    index.catch(() => {
      loaded = undefined;
    });
    loaded = { url, index };
  }
  return loaded.index;
}

/**
 * Newspapers from many countries, straight from their own feeds.
 *
 * GitHub Actions reads every feed in data/news.json a few times a day and writes one small
 * file, so there is no news API to pay for and nothing to rate limit.
 */
export const news: PerLanguageSource = {
  id: 'news',
  name: 'World news',
  kind: 'news',
  homepage: 'https://github.com/nabeelbaghoor/ananas/blob/main/data/news.json',
  languages: 'any',
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const index = await loadNews(ctx);
    return searchHeadlines(index, text, lang).slice(0, limit);
  },
};

export function searchHeadlines(index: NewsIndex, text: string, lang: string): RawResult[] {
  const phrase = fold(text);
  if (!phrase) return [];
  const words = phrase.split(' ').filter((word) => word.length > 1 || /\p{Script=Han}/u.test(word));
  const newest = index.headlines.reduce((max, item) => Math.max(max, item.d), 0);

  return index.headlines
    .filter((item) => item.l === lang)
    .map((item) => {
      const title = fold(item.t);
      const body = fold(item.s ?? '');
      let score = title.includes(phrase) ? 3 : body.includes(phrase) ? 1.5 : 0;
      if (words.length > 1) for (const word of words) score += (title.includes(word) ? 1 : body.includes(word) ? 0.4 : 0) / words.length;
      const ageInDays = (newest - item.d) / 1440;
      return { item, score: score === 0 ? 0 : score - Math.min(ageInDays, 7) * 0.08 };
    })
    .filter(({ score }) => score > 0.45)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => {
      const outlet = index.outlets[item.o];
      return {
        title: item.t,
        url: item.u,
        snippet: item.s,
        lang: item.l,
        country: outlet?.country,
        date: new Date(item.d * 60_000).toISOString(),
        facts: outlet ? [outlet.name] : [],
      };
    });
}
