import { withParams } from '../http.ts';
import { plainText } from '../text.ts';
import type { LangCode, PerLanguageSource } from '../types.ts';

const SITES: Record<LangCode, string> = {
  en: 'stackoverflow',
  es: 'es.stackoverflow',
  ja: 'ja.stackoverflow',
  pt: 'pt.stackoverflow',
  ru: 'ru.stackoverflow',
};

interface Question {
  title: string;
  link: string;
  score: number;
  answer_count: number;
  creation_date: number;
  tags: string[];
}

/** Stack Overflow is five separate sites. Each one only searches itself. */
export const stackOverflow: PerLanguageSource = {
  id: 'stackoverflow',
  name: 'Stack Overflow',
  kind: 'questions',
  homepage: 'https://stackoverflow.com',
  languages: Object.keys(SITES),
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const url = withParams('https://api.stackexchange.com/2.3/search/advanced', {
      q: text,
      site: SITES[lang],
      sort: 'relevance',
      order: 'desc',
      pagesize: Math.min(limit, 10),
    });
    const data = await ctx.fetchJson<{ items: Question[] }>(url);
    return data.items.map((item) => ({
      title: plainText(item.title),
      lang,
      url: item.link,
      snippet: item.tags.join(' · '),
      date: new Date(item.creation_date * 1000).toISOString(),
      facts: [`${item.answer_count} answers`, `score ${item.score}`],
    }));
  },
};
