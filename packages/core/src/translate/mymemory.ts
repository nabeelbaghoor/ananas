import { withParams } from '../http.ts';
import { getLanguage } from '../languages.ts';
import type { LangCode, Translation, Translator } from '../types.ts';

interface Answer {
  responseData?: { translatedText?: string; match?: number };
  responseStatus?: number | string;
  quotaFinished?: boolean | null;
}

const CODES: Record<LangCode, string> = { zh: 'zh-CN', no: 'nb-NO', sr: 'sr-Cyrl' };
const code = (lang: LangCode) => CODES[lang] ?? lang;

/**
 * MyMemory is a free translation memory. No key, but each visitor gets about 5,000
 * characters a day, so it comes after Wikipedia and after the browser's own translator.
 */
export const myMemoryTranslator: Translator = {
  id: 'mymemory',
  async translate(text, from, to, ctx) {
    if (new TextEncoder().encode(text).length > 480) return [];
    const answers = await Promise.allSettled(
      to.map(async (lang): Promise<Translation | undefined> => {
        const url = withParams('https://api.mymemory.translated.net/get', { q: text, langpair: `${code(from)}|${code(lang)}` });
        const data = await ctx.fetchJson<Answer>(url);
        const translated = data.responseData?.translatedText?.trim();
        // When something is wrong the service answers 200 and puts the warning in the translation.
        if (!translated || Number(data.responseStatus) !== 200 || data.quotaFinished) return undefined;
        if (/MYMEMORY WARNING|INVALID (SOURCE|TARGET) LANGUAGE|QUERY LENGTH LIMIT/i.test(translated)) return undefined;
        // Sometimes the "translation" into Arabic or Korean is the English text again.
        if (getLanguage(lang).script !== 'Latn' && !/[^\p{Script=Latin}\p{Script=Common}]/u.test(translated)) return undefined;
        return { lang, text: translated, via: 'mymemory', confidence: 0.85 * Math.min(1, data.responseData?.match ?? 0.8) };
      }),
    );
    return answers.flatMap((answer) => (answer.status === 'fulfilled' && answer.value ? [answer.value] : []));
  },
};
