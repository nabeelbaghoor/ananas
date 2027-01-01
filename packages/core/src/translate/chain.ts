import { within } from '../http.ts';
import type { Context, LangCode, Translation, Translator } from '../types.ts';

/** Below this we keep the translation, but still ask the next translator for a better one. */
const GOOD_ENOUGH = 0.65;

/** Nobody should wait longer than this for one translator. */
const PATIENCE_MS = 7000;

/**
 * Ask each translator in turn, best first. Each one only gets the languages that are still
 * missing or only have a weak translation. Languages nobody could translate keep the original text with low confidence, which
 * still finds names like "Rust" or "Toyota" that are written the same everywhere.
 */
export async function translateQuery(
  text: string,
  from: LangCode,
  languages: LangCode[],
  translators: Translator[],
  ctx: Context,
): Promise<Translation[]> {
  const found = new Map<LangCode, Translation>([[from, { lang: from, text, via: 'original', confidence: 1 }]]);
  for (const translator of translators) {
    const missing = languages.filter((lang) => (found.get(lang)?.confidence ?? 0) < GOOD_ENOUGH);
    if (missing.length === 0) break;
    ctx.signal?.throwIfAborted();
    try {
      for (const item of await within(translator.translate(text, from, missing, ctx), PATIENCE_MS, translator.id)) {
        if (item.confidence > (found.get(item.lang)?.confidence ?? 0)) found.set(item.lang, item);
      }
    } catch {
      // One translator being down is normal. The next one gets the languages it missed.
    }
  }
  return languages.map((lang) => found.get(lang) ?? { lang, text, via: 'original', confidence: 0.3 });
}

/** The languages that nobody could translate into. They are searched with the words as they were typed. */
export const untranslated = (translations: Translation[]): LangCode[] =>
  translations.filter((item) => item.via === 'original' && item.confidence < 1).map((item) => item.lang);
