import { getLanguage } from '../languages.ts';
import { wikipediaTranslator } from '../translate/wikipedia.ts';
import type { LangCode, Translation, Translator } from '../types.ts';
import { searchWords } from './plan.ts';
import type { ChatMessage, Writer } from './types.ts';

/** Uses words we already have, so nobody has to translate them again. */
export const knownWords = (words: Partial<Record<LangCode, string>>): Translator => ({
  id: 'question',
  translate: async (_text, _from, to) =>
    to.flatMap((lang): Translation[] => {
      const text = words[lang];
      return text ? [{ lang, text, via: 'question', confidence: 0.9 }] : [];
    }),
});

/**
 * Wikipedia may not know "tea came to Pakistan", but it knows "tea" and "Pakistan" in every
 * language, and together they find the pages.
 */
export const wordByWord: Translator = {
  id: 'words',
  async translate(text, from, to, ctx) {
    const words = searchWords(text, from).split(/\s+/).slice(0, 4);
    if (words.length < 2 || to.length === 0) return [];
    const found = await Promise.all(words.map((word) => wikipediaTranslator.translate(word, from, to, ctx).catch(() => [])));
    return to.flatMap((lang): Translation[] => {
      const parts = found.flatMap((items) => items.find((item) => item.lang === lang && item.confidence === 1)?.text ?? []);
      const confidence = parts.length >= words.length / 2 ? 0.7 : 0.4;
      return parts.length > 0 ? [{ lang, text: [...new Set(parts)].join(' '), via: 'words', confidence }] : [];
    });
  },
};

/** A small model makes words up in the languages it has seen little of. In these it does well. */
const MODEL_KNOWS = new Set<LangCode>('en zh es ar ru ja ko fr de pt it nl pl cs uk sv da no fi tr id vi ro hu el'.split(' '));

/** For the other languages, and before the model gets to try them. */
export const wordByWordWhereModelsFail: Translator = {
  id: wordByWord.id,
  translate: (text, from, to, ctx) =>
    wordByWord.translate(
      text,
      from,
      to.filter((lang) => !MODEL_KNOWS.has(lang)),
      ctx,
    ),
};

/**
 * Lets the language model translate what Wikipedia does not know. It is on the device already,
 * so this costs nothing and has no daily limit. It is not perfect in every language, hence the
 * lower confidence.
 */
export function modelTranslator(writer: Writer): Translator {
  return {
    id: 'model',
    async translate(text, from, to, ctx) {
      const written = await writer.write(translateMessages(text, from, to), { maxTokens: 24 * to.length, signal: ctx.signal });
      return readTranslations(written, to, text);
    },
  };
}

export function translateMessages(text: string, from: LangCode, to: LangCode[]): ChatMessage[] {
  const list = (codes: LangCode[]) => codes.map((code) => `${code} (${getLanguage(code).english})`).join(', ');
  return [
    {
      role: 'system',
      content:
        'You translate short web searches. Use the words people in each country really type. Write one line per language, only the language code, a colon and the translation.',
    },
    { role: 'user', content: 'Translate from English to de (German), es (Spanish), ja (Japanese): heat pump' },
    { role: 'assistant', content: 'de: Wärmepumpe\nes: bomba de calor\nja: ヒートポンプ' },
    { role: 'user', content: `Translate from ${getLanguage(from).english} to ${list(to)}: ${text}` },
  ];
}

const SCRIPTS: Record<string, RegExp> = {
  Hans: /\p{Script=Han}/u,
  Deva: /\p{Script=Devanagari}/u,
  Arab: /\p{Script=Arabic}/u,
  Beng: /\p{Script=Bengali}/u,
  Cyrl: /\p{Script=Cyrillic}/u,
  Jpan: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
  Kore: /\p{Script=Hangul}/u,
  Thai: /\p{Script=Thai}/u,
  Taml: /\p{Script=Tamil}/u,
  Telu: /\p{Script=Telugu}/u,
  Grek: /\p{Script=Greek}/u,
  Hebr: /\p{Script=Hebrew}/u,
};

/** A small model sometimes answers in the wrong script, or gives up and repeats the English words. Those are left out. */
export function readTranslations(written: string, to: LangCode[], original: string): Translation[] {
  const found = new Map<LangCode, Translation>();
  for (const line of written.split('\n')) {
    const [, code, rest] = /^\W*([a-z]{2})\b[^:：]*[:：]\s*(.+)$/i.exec(line) ?? [];
    const lang = code?.toLowerCase();
    const text = rest?.replace(/^["“«]+|["”».。]+$/g, '').trim();
    if (!lang || !text || !to.includes(lang) || found.has(lang) || text.length > 80) continue;
    const letters = SCRIPTS[getLanguage(lang).script];
    if (letters && !letters.test(text)) continue;
    // Korean with Chinese characters in it, or Russian with Latin ones, is the model losing its way.
    if (/\p{Script=Han}/u.test(text) && !['zh', 'ja'].includes(lang)) continue;
    if (text.toLowerCase() === original.toLowerCase()) continue;
    found.set(lang, { lang, text, via: 'model', confidence: 0.75 });
  }
  return [...found.values()];
}
