import { detectLanguage } from '../detect.ts';
import { withParams } from '../http.ts';
import type { LangCode, PerLanguageSource } from '../types.ts';

const LANG3: Record<LangCode, string> = {
  en: 'eng',
  zh: 'chi',
  hi: 'hin',
  es: 'spa',
  ar: 'ara',
  fr: 'fre',
  bn: 'ben',
  pt: 'por',
  ru: 'rus',
  ur: 'urd',
  id: 'ind',
  de: 'ger',
  ja: 'jpn',
  ko: 'kor',
  tr: 'tur',
  fa: 'per',
  vi: 'vie',
  it: 'ita',
  pl: 'pol',
  uk: 'ukr',
  th: 'tha',
  ta: 'tam',
  te: 'tel',
  mr: 'mar',
  sw: 'swa',
  nl: 'dut',
  ro: 'rum',
  el: 'gre',
  cs: 'cze',
  hu: 'hun',
  sv: 'swe',
  he: 'heb',
  da: 'dan',
  fi: 'fin',
  no: 'nor',
  bg: 'bul',
  sr: 'srp',
  ca: 'cat',
  az: 'aze',
};

interface Book {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  edition_count?: number;
}

export const openLibrary: PerLanguageSource = {
  id: 'open-library',
  name: 'Open Library',
  kind: 'books',
  homepage: 'https://openlibrary.org',
  languages: Object.keys(LANG3),
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const url = withParams('https://openlibrary.org/search.json', {
      // They refuse queries under three characters, but 地震 (earthquake) is a whole word in two.
      // With the language as part of the query it is long enough.
      q: `${text} language:${LANG3[lang]}`,
      limit: Math.min(limit, 10),
      fields: 'key,title,author_name,first_publish_year,cover_i,edition_count',
    });
    const data = await ctx.fetchJson<{ docs: Book[] }>(url);
    return data.docs.map((book) => ({
      title: book.title,
      lang: detectLanguage(book.title, lang),
      url: `https://openlibrary.org${book.key}`,
      snippet: book.author_name?.slice(0, 3).join(', '),
      date: book.first_publish_year?.toString(),
      image: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-S.jpg` : undefined,
      concept: `book:${book.key}`,
    }));
  },
};
