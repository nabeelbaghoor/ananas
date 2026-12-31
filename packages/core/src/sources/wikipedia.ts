import { withParams } from '../http.ts';
import { shorten } from '../text.ts';
import type { PerLanguageSource } from '../types.ts';

interface Page {
  title: string;
  index: number;
  fullurl?: string;
  extract?: string;
  thumbnail?: { source: string };
  pageprops?: { wikibase_item?: string; disambiguation?: string };
}

export const wikipedia: PerLanguageSource = {
  id: 'wikipedia',
  name: 'Wikipedia',
  kind: 'reference',
  homepage: 'https://www.wikipedia.org',
  languages: 'any',
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const url = withParams(`https://${lang}.wikipedia.org/w/api.php`, {
      action: 'query',
      generator: 'search',
      gsrsearch: text,
      gsrlimit: Math.min(limit, 10),
      prop: 'extracts|info|pageprops|pageimages',
      exintro: 1,
      explaintext: 1,
      exlimit: 'max',
      exchars: 300,
      inprop: 'url',
      ppprop: 'wikibase_item|disambiguation',
      piprop: 'thumbnail',
      pithumbsize: 160,
      format: 'json',
      formatversion: 2,
      origin: '*',
    });
    const data = await ctx.fetchJson<{ query?: { pages?: Page[] } }>(url);
    return (data.query?.pages ?? [])
      .filter((page) => page.pageprops?.disambiguation === undefined) // A list of everything called "Dream" answers nothing.
      .sort((a, b) => a.index - b.index)
      .map((page) => ({
        title: page.title,
        lang,
        url: page.fullurl ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replaceAll(' ', '_'))}`,
        snippet: shorten((page.extract ?? '').replace(/\s+/g, ' ').trim()),
        image: page.thumbnail?.source,
        concept: page.pageprops?.wikibase_item,
      }));
  },
};
