import { withParams } from '../http.ts';
import { normalizeCode } from '../languages.ts';
import { fold } from '../text.ts';
import type { Context, LangCode, Translation, Translator } from '../types.ts';

interface WikiPage {
  title: string;
  missing?: boolean;
  langlinks?: { lang: string; title: string }[];
  pageprops?: { disambiguation?: string; wikibase_item?: string };
}

/** Wikipedia uses its own codes for a few languages. */
const FROM_WIKI: Record<string, LangCode> = { simple: '', 'zh-yue': '', yue: '', als: '' };

/**
 * Translate a query by looking it up as an encyclopedia title.
 *
 * Millions of people have already linked the same idea across hundreds of languages on
 * Wikipedia. For names, places, objects and concepts those links beat machine translation,
 * they cost nothing, and one request covers every language at once.
 */
export const wikipediaTranslator: Translator = {
  id: 'wikipedia',
  async translate(text, from, to, ctx) {
    const url = withParams(`https://${from}.wikipedia.org/w/api.php`, {
      action: 'query',
      generator: 'search',
      gsrsearch: text,
      gsrwhat: 'nearmatch',
      gsrlimit: 1,
      redirects: 1,
      prop: 'langlinks|pageprops',
      ppprop: 'disambiguation|wikibase_item',
      lllimit: 'max',
      format: 'json',
      formatversion: 2,
      origin: '*',
    });
    const data = await ctx.fetchJson<{ query?: { pages?: WikiPage[] } }>(url);
    const page = data.query?.pages?.[0];
    if (!page || page.missing || page.pageprops?.disambiguation !== undefined) return [];

    const titles = new Map<LangCode, string>();
    for (const link of page.langlinks ?? []) {
      const code = link.lang in FROM_WIKI ? FROM_WIKI[link.lang] : normalizeCode(link.lang);
      if (code && !titles.has(code)) titles.set(code, cleanTitle(link.title));
    }
    const confidence = keepsMeaning(text, page.title) ? 1 : 0.6;
    await replaceScientificNames(titles, to, page.pageprops?.wikibase_item, ctx);

    return to.flatMap((lang): Translation[] => {
      const title = titles.get(lang);
      return title ? [{ lang, text: title, via: 'wikipedia', confidence }] : [];
    });
  },
};

/**
 * "Heat pumps" leads to the article "Heat pump", which is what we want. "Freelance marketplace"
 * leads to "Freelancer", which lost a word on the way. The second kind is only a fallback.
 */
export function keepsMeaning(query: string, title: string): boolean {
  const stem = (word: string) => word.slice(0, 4);
  const inTitle = new Set(fold(title).split(' ').map(stem));
  const words = fold(query).split(' ');
  return words.length === 1 || words.every((word) => inTitle.has(stem(word)));
}

/** "Mercury (planet)" is a good article title and a bad search query. */
export function cleanTitle(title: string): string {
  return title.replace(/\s*[(（][^)）]*[)）]\s*$/u, '').trim() || title;
}

/**
 * Some Wikipedias title plants and animals by their Latin name, so "pineapple" becomes
 * "Ananas comosus" in Spanish. Nobody searches for that. When two languages share the same
 * Latin name we ask Wikidata for the everyday word instead.
 */
async function replaceScientificNames(
  titles: Map<LangCode, string>,
  wanted: LangCode[],
  item: string | undefined,
  ctx: Context,
): Promise<void> {
  const seen = new Map<string, number>();
  for (const title of titles.values()) seen.set(title, (seen.get(title) ?? 0) + 1);
  const latin = [...seen].find(([title, times]) => times > 1 && /^[A-Z][a-z]+ [a-z]+$/.test(title))?.[0];
  const affected = wanted.filter((lang) => latin && titles.get(lang) === latin);
  if (!latin || !item || affected.length === 0) return;

  type Entity = { labels?: Record<string, { value: string }>; aliases?: Record<string, { value: string }[]> };
  const url = withParams('https://www.wikidata.org/w/api.php', {
    action: 'wbgetentities',
    ids: item,
    props: 'labels|aliases',
    languages: affected.join('|'),
    format: 'json',
    origin: '*',
  });
  const data = await ctx.fetchJson<{ entities?: Record<string, Entity> }>(url).catch(() => undefined);
  const entity = data?.entities?.[item];
  const genus = latin.split(' ')[0]?.toLowerCase();
  for (const lang of affected) {
    const names = [entity?.labels?.[lang]?.value, ...(entity?.aliases?.[lang] ?? []).map((alias) => alias.value)];
    const everyday = names.find((name) => name && name !== latin && !name.toLowerCase().startsWith(`${genus} `));
    if (everyday) titles.set(lang, everyday);
  }
}
