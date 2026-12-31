import { withParams } from '../http.ts';
import type { BatchSource } from '../types.ts';

interface Repo {
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  language: string | null;
  pushed_at: string;
}

/**
 * GitHub allows 10 anonymous searches a minute, so one request per language would run out
 * after a single search. It also accepts up to five ORs, so we send the translations together.
 */
export const github: BatchSource = {
  id: 'github',
  name: 'GitHub',
  kind: 'code',
  homepage: 'https://github.com',
  languages: 'any',
  mode: 'batch',
  async search(queries, ctx) {
    const unique = [...new Map(queries.map((query) => [query.text.toLowerCase(), query])).values()].slice(0, 6);
    const limit = Math.min(
      30,
      unique.reduce((sum, query) => sum + query.limit, 0),
    );
    const url = withParams('https://api.github.com/search/repositories', {
      // Without a few stars it is mostly homework, empty projects and advertising.
      q: `${unique.map((query) => `"${query.text.replaceAll('"', ' ')}"`).join(' OR ')} stars:>2`,
      per_page: limit,
    });
    const data = await ctx.fetchJson<{ items: Repo[] }>(url, { headers: { accept: 'application/vnd.github+json' } });
    return data.items.map((repo) => {
      const text = `${repo.full_name} ${repo.description ?? ''}`.toLowerCase();
      return {
        title: repo.full_name,
        url: repo.html_url,
        snippet: repo.description ?? '',
        lang: unique.find((query) => text.includes(query.text.toLowerCase()))?.lang,
        date: repo.pushed_at,
        facts: [`★ ${repo.stargazers_count.toLocaleString('en')}`, ...(repo.language ? [repo.language] : [])],
      };
    });
  },
};
