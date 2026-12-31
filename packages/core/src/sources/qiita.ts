import { withParams } from '../http.ts';
import { plainText, shorten } from '../text.ts';
import type { PerLanguageSource } from '../types.ts';

interface Post {
  title: string;
  url: string;
  rendered_body: string;
  likes_count: number;
  created_at: string;
}

/** Where Japanese programmers write. Almost none of it is ever translated. */
export const qiita: PerLanguageSource = {
  id: 'qiita',
  name: 'Qiita',
  kind: 'questions',
  homepage: 'https://qiita.com',
  languages: ['ja'],
  mode: 'per-language',
  async search({ text, limit }, ctx) {
    const url = withParams('https://qiita.com/api/v2/items', { query: text, per_page: Math.min(limit, 5) });
    const data = await ctx.fetchJson<Post[]>(url);
    return data.map((post) => ({
      title: post.title,
      lang: 'ja',
      url: post.url,
      snippet: shorten(plainText(post.rendered_body.slice(0, 1500))),
      date: post.created_at,
      facts: [`${post.likes_count} likes`],
    }));
  },
};
