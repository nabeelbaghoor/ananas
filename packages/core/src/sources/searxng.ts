import { withParams } from '../http.ts';
import type { PerLanguageSource } from '../types.ts';

interface Item {
  title: string;
  url: string;
  content?: string;
  publishedDate?: string | null;
  engines?: string[];
}

/**
 * SearXNG is an open source metasearch engine you run yourself. With it, Ananas can also ask
 * the big web search engines, each in its own language, without an API key.
 */
export const searxng: PerLanguageSource = {
  id: 'searxng',
  name: 'SearXNG',
  kind: 'web',
  homepage: 'https://docs.searxng.org',
  languages: 'any',
  needsServer: true,
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const data = await ctx.fetchJson<{ results: Item[] }>(withParams(`${ctx.server}/api/searxng`, { q: text, language: lang }));
    return data.results.slice(0, limit).map((item) => ({
      title: item.title,
      url: item.url,
      snippet: item.content,
      date: item.publishedDate ?? undefined,
      facts: item.engines?.slice(0, 3),
    }));
  },
};
