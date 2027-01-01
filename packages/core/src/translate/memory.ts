import type { Context, LangCode, Translation } from '../types.ts';

/** What a translator said last time. `null` means that it was asked and does not know. */
type Known = Pick<Translation, 'text' | 'confidence'> | null;

/** Keeps translations between searches, so that a small daily allowance is not spent on the same words twice. */
export interface TranslationMemory {
  get(key: string): Known | undefined;
  set(key: string, known: Known): void;
}

/** A translator's answers, for the languages that it has answered before. */
export function recall(via: string, text: string, from: LangCode, to: LangCode[], { memory }: Context) {
  const key = (lang: LangCode) => [via, from, lang, text].join('|');
  const known = new Map(to.map((lang) => [lang, memory?.get(key(lang))] as const));
  return {
    translations: to.flatMap((lang): Translation[] => {
      const found = known.get(lang);
      return found ? [{ lang, via, ...found }] : [];
    }),
    missing: to.filter((lang) => known.get(lang) === undefined),
    /** Only for real answers. A service that is down or used up for today may know it tomorrow. */
    keep: (lang: LangCode, found: Translation | undefined) =>
      memory?.set(key(lang), found ? { text: found.text, confidence: found.confidence } : null),
  };
}
