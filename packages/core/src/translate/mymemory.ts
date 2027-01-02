import { HttpError, withParams } from '../http.ts';
import { getLanguage } from '../languages.ts';
import { fold } from '../text.ts';
import type { Context, LangCode, Translation, Translator } from '../types.ts';
import { recall, type TranslationMemory } from './memory.ts';

interface Match {
  segment: string;
  translation: string;
  match: number;
  /** 0 to 100, as text or as a number. 0 means nobody checked it. */
  quality?: number | string;
  'created-by'?: string;
}

interface Answer {
  matches?: Match[];
  responseStatus?: number | string;
  quotaFinished?: boolean | null;
}

const CODES: Record<LangCode, string> = { zh: 'zh-CN', no: 'nb-NO', sr: 'sr-Cyrl' };
const code = (lang: LangCode) => CODES[lang] ?? lang;

/** Below this nobody checked the translation. Many of those are film subtitles that slipped by a line. */
const TRUSTED = 60;

/**
 * Once the day's allowance is gone, every further question only costs time. We look again after a
 * while, because somebody who changes to another network may have some left there.
 */
const REST_MS = 15 * 60 * 1000;
const restUntil = new WeakMap<TranslationMemory, number>();
const rest = ({ memory }: Context) => memory && restUntil.set(memory, Date.now() + REST_MS);
const rests = ({ memory }: Context) => memory !== undefined && Date.now() < (restUntil.get(memory) ?? 0);

/**
 * MyMemory is a free translation memory. No key, but each visitor gets about 5,000
 * characters a day, so it comes after Wikipedia and after the browser's own translator.
 *
 * Its first answer is the most similar sentence somebody translated before. For "how to make
 * soap" that is "how to make", and the soap is gone. So we choose from all its answers ourselves.
 */
export const myMemoryTranslator: Translator = {
  id: 'mymemory',
  async translate(text, from, to, ctx) {
    if (new TextEncoder().encode(text).length > 480) return [];
    const { translations, missing, keep } = recall('mymemory', text, from, to, ctx);
    if (rests(ctx)) return translations;
    const answers = await Promise.allSettled(
      missing.map(async (lang): Promise<Translation | undefined> => {
        const best =
          bestMatch(text, lang, await ask(text, from, lang, ctx)) ??
          // The full stop makes its memory a little less sure, and then it translates the text itself.
          bestMatch(text, lang, await ask(`${text}.`, from, lang, ctx));
        const found = best && { lang, text: best.text, via: 'mymemory', confidence: 0.85 * Math.min(1, best.match) };
        keep(lang, found);
        return found;
      }),
    );
    return [...translations, ...answers.flatMap((answer) => (answer.status === 'fulfilled' && answer.value ? [answer.value] : []))];
  },
};

async function ask(text: string, from: LangCode, lang: LangCode, ctx: Context): Promise<Match[]> {
  const url = withParams('https://api.mymemory.translated.net/get', { q: text, langpair: `${code(from)}|${code(lang)}` });
  const data = await ctx.fetchJson<Answer>(url).catch((error: unknown) => {
    if (error instanceof HttpError && error.status === 429) rest(ctx);
    throw error;
  });
  // Some refusals come as a 200, with the warning in the place of the translation.
  const usedUp = Number(data.responseStatus) === 429 || data.quotaFinished;
  if (usedUp) rest(ctx);
  if (usedUp || Number(data.responseStatus) !== 200) throw new Error('has no translation for us now');
  return data.matches ?? [];
}

/** The best translation of exactly this text, or nothing. A translation of a similar text is a different search. */
export function bestMatch(text: string, lang: LangCode, matches: Match[]): { text: string; match: number } | undefined {
  const usable = matches.flatMap((item) => {
    const machine = item['created-by'] === 'MT!';
    const translated = trimSentence((item.translation ?? '').normalize('NFKC'));
    if (!translated || !(machine || fold(item.segment) === fold(text))) return [];
    if (/MYMEMORY WARNING|INVALID (SOURCE|TARGET) LANGUAGE|QUERY LENGTH LIMIT/i.test(translated)) return [];
    // Sometimes the "translation" into Arabic or Korean is the English text again.
    if (getLanguage(lang).script !== 'Latn' && !/[^\p{Script=Latin}\p{Script=Common}]/u.test(translated)) return [];
    const quality = Number(item.quality) || 0;
    // Article titles are linked by people, even when nobody rated them here.
    const trust = machine ? 85 : item['created-by'] === 'Wikipedia' ? Math.max(quality, 70) : quality;
    return [{ text: translated, match: Number(item.match) || 0, trust }];
  });
  // Two people who came up with the same words are probably right.
  const support = (item: { text: string }) => usable.filter((other) => fold(other.text) === fold(item.text)).length - 1;
  const [best] = usable.filter((item) => item.trust >= TRUSTED).sort((a, b) => b.trust + 10 * support(b) - a.trust - 10 * support(a));
  return best;
}

/** "Gempa bumi." and "¿Cómo se hace?" are sentences. As a search query the marks around them only get in the way. */
function trimSentence(text: string): string {
  return text.replace(/^[\s\p{Pd}\u2212¿¡«"“„]+|[\s.。…!！?？,»"”]+$/gu, '');
}
