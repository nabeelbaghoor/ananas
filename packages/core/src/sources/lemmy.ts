import { withParams } from '../http.ts';
import { plainText, shorten } from '../text.ts';
import type { PerLanguageSource } from '../types.ts';

interface PostView {
  post: { name: string; ap_id: string; body?: string; published: string };
  community: { title: string };
  counts: { comments: number; score: number };
}

/** Lemmy is a network of independent forums, many of them run in their own language. */
export const lemmy: PerLanguageSource = {
  id: 'lemmy',
  name: 'Lemmy',
  kind: 'questions',
  homepage: 'https://join-lemmy.org',
  languages: ['en', 'de', 'fr', 'es', 'pt', 'it', 'nl', 'pl', 'sv', 'da', 'fi', 'tr'],
  mode: 'per-language',
  async search({ text, limit }, ctx) {
    const url = withParams('https://lemmy.world/api/v3/search', { q: text, type_: 'Posts', sort: 'TopAll', limit: Math.min(limit, 10) });
    const data = await ctx.fetchJson<{ posts: PostView[] }>(url);
    return data.posts.map(({ post, community, counts }) => ({
      title: post.name,
      url: post.ap_id,
      snippet: shorten(plainText(post.body)),
      date: post.published,
      facts: [community.title, `${counts.comments} comments`],
    }));
  },
};
