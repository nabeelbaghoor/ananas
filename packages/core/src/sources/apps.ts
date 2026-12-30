import { withParams } from '../http.ts';
import { getLanguage, LANGUAGES } from '../languages.ts';
import { shorten } from '../text.ts';
import type { PerLanguageSource } from '../types.ts';

interface App {
  trackName: string;
  trackViewUrl: string;
  description?: string;
  artworkUrl100?: string;
  averageUserRating?: number;
  userRatingCount?: number;
  currentVersionReleaseDate?: string;
  bundleId: string;
}

/** Every country has its own App Store, and most of what is in them never shows up in yours. */
export const appStore: PerLanguageSource = {
  id: 'app-store',
  name: 'App Store',
  kind: 'apps',
  homepage: 'https://www.apple.com/app-store/',
  languages: LANGUAGES.filter((lang) => lang.stores.length > 0).map((lang) => lang.code),
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const country = getLanguage(lang).stores[0];
    if (!country) return [];
    const url = withParams('https://itunes.apple.com/search', { term: text, country, entity: 'software', limit: Math.min(limit, 10) });
    const data = await ctx.fetchJson<{ results: App[] }>(url);
    return data.results.map((app) => ({
      title: app.trackName,
      url: app.trackViewUrl,
      snippet: shorten((app.description ?? '').replace(/\s+/g, ' ').trim()),
      image: app.artworkUrl100,
      country: country.toUpperCase(),
      date: app.currentVersionReleaseDate,
      concept: `app:${app.bundleId}`,
      facts:
        app.averageUserRating && app.userRatingCount
          ? [`★ ${app.averageUserRating.toFixed(1)}`, `${app.userRatingCount.toLocaleString('en')} ratings`]
          : [],
    }));
  },
};
