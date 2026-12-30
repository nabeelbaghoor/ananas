import { withParams } from '../http.ts';
import type { PerLanguageSource } from '../types.ts';

type Piece = { value: string; is_bold: boolean };
interface Item {
  url: string;
  title: Piece[] | string;
  extract: Piece[] | string;
}

const join = (pieces: Piece[] | string) => (typeof pieces === 'string' ? pieces : pieces.map((piece) => piece.value).join(''));

/** Mwmbl is a free, non-profit web index built by volunteers. It is the "whole web" part of Ananas. */
export const mwmbl: PerLanguageSource = {
  id: 'mwmbl',
  name: 'Mwmbl',
  kind: 'web',
  homepage: 'https://mwmbl.org',
  languages: 'any',
  mode: 'per-language',
  async search({ text, limit }, ctx) {
    const data = await ctx.fetchJson<Item[]>(withParams('https://api.mwmbl.org/api/v1/search/', { s: text }));
    return data
      .filter((item) => !/\bwikipedia\.org\//.test(item.url)) // Wikipedia has its own source.
      .slice(0, limit)
      .map((item) => ({ title: join(item.title), url: item.url, snippet: join(item.extract) }));
  },
};
