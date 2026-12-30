import { getLanguage, LANGUAGES } from './languages.ts';
import { fold } from './text.ts';
import type { LangCode } from './types.ts';

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/**
 * Guess the language of a short text from its letters.
 *
 * Queries are often one or two words, which is too little for statistical detectors.
 * The script settles most cases. When several languages share a script we use letters
 * that only one of them has, then fall back to `hint` (usually the interface language).
 */
export function detectLanguage(input: string, hint: LangCode = 'en'): LangCode {
  const text = input.replace(/https?:\/\/\S+/g, ' ');
  const letters = count(text, /\p{L}/gu);
  if (letters === 0) return hint;
  const share = (pattern: RegExp) => count(text, pattern) / letters;

  if (share(/\p{Script=Hangul}/gu) > 0.3) return 'ko';
  if (share(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu) > 0.1) return 'ja';
  if (share(/\p{Script=Han}/gu) > 0.3) return hint === 'ja' ? 'ja' : 'zh';

  if (share(/\p{Script=Arabic}/gu) > 0.3) {
    if (/[ٹڈڑںےھہ]/u.test(text)) return 'ur';
    // Arabic typed on a Persian keyboard has Persian letters in it, so look at the words first.
    if (count(text, ARABIC_WORDS) >= 2) return 'ar';
    if (/[پچژگکی]/u.test(text)) return hint === 'ur' ? 'ur' : 'fa';
    return hintIfScript(hint, 'Arab') ?? 'ar';
  }
  if (share(/\p{Script=Cyrillic}/gu) > 0.3) {
    if (/[іїєґ]/iu.test(text)) return 'uk';
    if (/[ђјљњћџ]/iu.test(text)) return 'sr';
    if (/[ыэё]/iu.test(text)) return 'ru';
    return hintIfScript(hint, 'Cyrl') ?? 'ru';
  }
  if (share(/\p{Script=Devanagari}/gu) > 0.3) {
    if (/ळ/u.test(text)) return 'mr';
    return hintIfScript(hint, 'Deva') ?? 'hi';
  }

  const single: [RegExp, LangCode][] = [
    [/\p{Script=Bengali}/gu, 'bn'],
    [/\p{Script=Tamil}/gu, 'ta'],
    [/\p{Script=Telugu}/gu, 'te'],
    [/\p{Script=Thai}/gu, 'th'],
    [/\p{Script=Hebrew}/gu, 'he'],
    [/\p{Script=Greek}/gu, 'el'],
  ];
  for (const [pattern, code] of single) if (share(pattern) > 0.3) return code;

  return detectLatin(text, hint) ?? hintIfScript(hint, 'Latn') ?? 'en';
}

function hintIfScript(hint: LangCode, script: string): LangCode | undefined {
  return LANGUAGES.some((lang) => lang.code === hint) && getLanguage(hint).script === script ? hint : undefined;
}

const ARABIC_WORDS = /(?<!\p{L})(من|ف[يی]|عل[ىی]|إل[ىی]|هذا|هذه|الت[يی]|الذ[يی]|ال\p{L}{3,}ة)(?!\p{L})/gu;

/** Letters that (among the languages we support) point to one language. */
const LATIN_LETTERS: [RegExp, LangCode][] = [
  [/[ơưđ]|[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu, 'vi'],
  [/ə/iu, 'az'],
  [/[ğış]/u, 'tr'],
  [/[łżźćńśąę]/iu, 'pl'],
  [/[řěůďť]/iu, 'cs'],
  [/[őű]/iu, 'hu'],
  [/[ñ¿¡]/iu, 'es'],
  [/ß/iu, 'de'],
  [/[ãõ]/iu, 'pt'],
  [/[țș]/iu, 'ro'],
];

/** Very common short words. Only used when there are at least two words to look at. */
const LATIN_WORDS: Partial<Record<LangCode, string>> = {
  en: 'the of and to in is for how what why with from are best where',
  es: 'el la los las de del y en que se hace es son como para por con una mejor donde',
  fr: 'le la les des du et en est pour comment avec une dans sur quel meilleur',
  de: 'der die das und ist für wie mit ein eine von zu im den was beste',
  pt: 'o os as do da dos e em que como para por com uma melhor onde',
  it: 'il lo gli di del della e che come per con una nel sono migliore dove',
  id: 'yang dan di ke dari untuk cara dengan apa adalah ini itu terbaik',
  tr: 've bir bu için ile nasıl ne en iyi nedir nerede',
  nl: 'de het een en van voor met hoe wat is op beste waar',
  sv: 'och att det som en är för med hur vad på bästa',
  pl: 'i w na jak co do z się jest dla najlepszy gdzie',
  ro: 'și în cum pentru cu este ce un o din cel mai',
  sw: 'ya wa na kwa ni katika jinsi gani nini bora',
};

function detectLatin(text: string, hint: LangCode): LangCode | undefined {
  for (const [pattern, code] of LATIN_LETTERS) if (pattern.test(text)) return code;
  const words = fold(text).split(' ');
  if (words.length < 2) return undefined;
  let best: LangCode | undefined;
  let bestHits = 0;
  let tie = false;
  for (const [code, list] of Object.entries(LATIN_WORDS)) {
    const known = new Set(fold(list ?? '').split(' '));
    const hits = words.filter((word) => known.has(word)).length;
    if (hits > bestHits) [best, bestHits, tie] = [code, hits, false];
    else if (hits === bestHits && hits > 0) tie = true;
  }
  // One shared word ("do", "de", "die") is not enough to overrule what we already expect.
  return tie || (bestHits < 2 && best !== hint && hint !== 'en') ? undefined : best;
}
