import { withParams } from '../http.ts';
import type { PerLanguageSource } from '../types.ts';

interface Hit {
  objectID: string;
  title: string;
  url?: string;
  points: number;
  num_comments: number;
  created_at: string;
}

export const hackerNews: PerLanguageSource = {
  id: 'hacker-news',
  name: 'Hacker News',
  kind: 'questions',
  homepage: 'https://news.ycombinator.com',
  languages: ['en'],
  mode: 'per-language',
  async search({ text, limit }, ctx) {
    const url = withParams('https://hn.algolia.com/api/v1/search', { query: text, tags: 'story', hitsPerPage: Math.min(limit, 10) });
    const data = await ctx.fetchJson<{ hits: Hit[] }>(url);
    return data.hits.map((hit) => ({
      title: hit.title,
      url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
      lang: 'en',
      date: hit.created_at,
      facts: [
        ...(hit.url ? [new URL(hit.url).hostname.replace(/^www\./, '')] : []),
        `${hit.points} points`,
        `${hit.num_comments} comments`,
      ],
    }));
  },
};
