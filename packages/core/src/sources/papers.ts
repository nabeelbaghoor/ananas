import { detectLanguage } from '../detect.ts';
import { withParams } from '../http.ts';
import { plainText, shorten } from '../text.ts';
import type { LangCode, PerLanguageSource } from '../types.ts';

interface Article {
  bibjson: {
    title?: string;
    abstract?: string;
    year?: string;
    link?: { url: string }[];
    identifier?: { id: string; type: string }[];
    journal?: { title?: string; language?: string[]; country?: string };
  };
}

/** Open access journals from over 130 countries, filtered by the language they publish in. */
export const doaj: PerLanguageSource = {
  id: 'doaj',
  name: 'DOAJ',
  kind: 'papers',
  homepage: 'https://doaj.org',
  languages: 'any',
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const query = `${text.replace(/[/\\"():[\]{}~^*?!+-]/g, ' ')} AND bibjson.journal.language:${lang.toUpperCase()}`;
    const url = withParams(`https://doaj.org/api/search/articles/${encodeURIComponent(query)}`, { pageSize: Math.min(limit, 10) });
    const data = await ctx.fetchJson<{ results: Article[] }>(url);
    return data.results.flatMap(({ bibjson }) => {
      const doi = bibjson.identifier?.find((item) => item.type.toLowerCase() === 'doi')?.id;
      const link = doi ? `https://doi.org/${doi}` : bibjson.link?.[0]?.url;
      if (!bibjson.title || !link) return [];
      return {
        title: plainText(bibjson.title),
        url: link,
        snippet: shorten(plainText(bibjson.abstract)),
        country: bibjson.journal?.country,
        date: bibjson.year,
        facts: bibjson.journal?.title ? [bibjson.journal.title] : [],
      };
    });
  },
};

const LANG3: Record<LangCode, string> = {
  zh: 'chi',
  es: 'spa',
  ru: 'rus',
  de: 'ger',
  fr: 'fre',
  ja: 'jpn',
  pt: 'por',
  tr: 'tur',
  it: 'ita',
  pl: 'pol',
  ko: 'kor',
  fa: 'per',
  uk: 'ukr',
  cs: 'cze',
  hu: 'hun',
  nl: 'dut',
  sv: 'swe',
};

interface Paper {
  title: string;
  source: string;
  id: string;
  doi?: string;
  authorString?: string;
  journalTitle?: string;
  pubYear?: string;
}

/** Medicine and biology. Titles are often given in English even when the paper is not. */
export const europePmc: PerLanguageSource = {
  id: 'europe-pmc',
  name: 'Europe PMC',
  kind: 'papers',
  homepage: 'https://europepmc.org',
  languages: ['en', ...Object.keys(LANG3)],
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const url = withParams('https://www.ebi.ac.uk/europepmc/webservices/rest/search', {
      query: `(${text.replace(/[()":]/g, ' ')}) AND LANG:${LANG3[lang] ?? 'eng'}`,
      format: 'json',
      pageSize: Math.min(limit, 10),
    });
    const data = await ctx.fetchJson<{ resultList: { result: Paper[] } }>(url);
    return data.resultList.result.map((paper) => ({
      title: plainText(paper.title).replace(/^\[(.*)\]\.?$/, '$1'),
      lang: detectLanguage(plainText(paper.title), lang),
      url: paper.doi ? `https://doi.org/${paper.doi}` : `https://europepmc.org/article/${paper.source}/${paper.id}`,
      snippet: shorten(paper.authorString ?? '', 140),
      date: paper.pubYear,
      facts: paper.journalTitle ? [paper.journalTitle] : [],
    }));
  },
};
