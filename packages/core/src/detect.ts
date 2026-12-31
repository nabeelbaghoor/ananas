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
    // Russian only writes ъ before a soft vowel (объект). In Bulgarian it is a vowel itself (България).
    if (/ъ(?![еёюя])/iu.test(text)) return 'bg';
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

/** Letters that (among the languages we support) point to one language. They settle a tie. */
const LATIN_LETTERS: [RegExp, LangCode][] = [
  [/[ơư]|[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu, 'vi'],
  [/ə/iu, 'az'],
  [/[ğış]/u, 'tr'],
  [/[łżźńśąę]/iu, 'pl'],
  [/[řěůďť]/iu, 'cs'],
  [/[őű]/iu, 'hu'],
  [/[ñ¿¡]/iu, 'es'],
  [/ß/iu, 'de'],
  [/[ãõ]/iu, 'pt'],
  [/[țș]/iu, 'ro'],
  [/đ/iu, 'vi'],
];

/** Every letter outside a to z that a language writes with. Foreign names and loan words have others. */
const LATIN_ALPHABETS: Partial<Record<LangCode, string>> = {
  es: 'áéíóúüñ',
  fr: 'àâæçéèêëîïôœùûüÿ',
  de: 'äöüß',
  pt: 'áâãàçéêíóôõú',
  it: 'àèéìíòóù',
  tr: 'çğıöşüâîû',
  az: 'çəğıöşü',
  vi: 'àáâãèéêìíòóôõùúýăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ',
  nl: 'éëïóöü',
  sv: 'åäöé',
  da: 'æøåé',
  no: 'æøåéòôó',
  fi: 'äöå',
  pl: 'ąćęłńóśźż',
  cs: 'áčďéěíňóřšťúůýž',
  hu: 'áéíóöőúüű',
  ro: 'ăâîșțşţ',
  sr: 'čćđšž',
  ca: 'àçèéíïòóúü',
};

/** Very common short words. They are in nearly every sentence, whatever it is about. */
export const COMMON_WORDS: Partial<Record<LangCode, string>> = {
  en: 'the of and to in is for how what why with from are best where a i it its this that on you your at by be has was were not as an or we our can after when which who does did they',
  es: 'el la los las de del y en que se hace es son como para por con una un su al más mejor donde no lo sus tras entre a ante pero sin este esta desde sobre cual cuando cuanto quien muy',
  fr: 'le la les des du de et en est pour comment avec une un dans sur quel meilleur au aux par qui que ce son ses pas plus sont il se a l d qu n y nous vous nos ne on cette ces leur mais ou pourquoi quand quelle quels quelles',
  de: 'der die das und ist für wie mit ein eine von zu im den was beste dem des in auf nicht sich auch bei nach am sind es als aus an wird einen warum wann welche welcher welches wer wir ich',
  pt: 'o os a as do da dos das de e em que como para por com uma um melhor onde no na nos nas se ao não mais é sua seu são foi quando qual quais quem você nós porque',
  it: 'il lo la gli di del della dei delle e che come per con una un nel nella sono migliore dove non si al alla da le più è i in su anche l d perché quando quale quali quanto',
  id: 'yang dan di ke dari untuk cara dengan apa adalah ini itu terbaik pada dalam akan tidak oleh karena bisa bahwa jadi saat hingga usai soal warga mengapa kenapa kapan siapa kita saya bagaimana',
  ms: 'yang dan di ke dari untuk cara dengan apa adalah ini itu terbaik pada dalam akan tidak oleh kerana boleh bahawa ialah mengapa kenapa siapa kita saya bagaimana',
  tr: 've bir bu için ile nasıl ne en iyi nedir nerede da de olarak çok daha gibi sonra kadar olan oldu neden niçin niye hangi',
  az: 've bir bu üçün ilə necə nə ən yaxşı da də olan sonra edib olub görə haqqında niyə hansı',
  nl: 'de het een en van voor met hoe wat is op beste waar in te dat die niet zijn aan er om ook bij naar door uit waarom wanneer welke wie ik wij',
  sv: 'och att det som en är för med hur vad på bästa i av den till ett har inte om efter från de var kan varför när vilken vilka vem',
  da: 'og at det som en er for med hvordan hvad på bedste i af den til et har ikke om efter fra de var kan der blev være sig ved mod også nye år hvorfor hvornår hvilken hvem',
  no: 'og å at det som en er for med hvordan hva på beste i av den til et har ikke om etter fra de var kan ble være seg ved mot også nye år hvorfor når hvilken hvem',
  fi: 'ja on ei että se oli ovat kun mutta myös joka mikä miten mitä paras kuin hän sen olla mukaan miksi milloin kuka missä',
  pl: 'i w na jak co do z się jest dla najlepszy gdzie o nie to że od po za przez są ze oraz dlaczego kiedy który które która',
  cs: 'a v na jak co do z se je pro nejlepší kde o ne to že od po za ve jsou podle který která i k proč kdy kdo',
  hu: 'a az és hogy nem is egy van volt meg mi hogyan legjobb hol ez csak már el még után szerint miért mikor melyik',
  ro: 'și în cum pentru cu este ce un o din cel mai de la pe a au nu să care sunt fost al ale după când',
  sr: 'i u na je da se za od su o sa ne kako šta koji koja koje nije će iz do po bi što gde najbolji zašto kada',
  sw: 'ya wa na kwa ni katika jinsi gani nini bora za la cha hiyo huo baada kuwa wake hayo yake wapi',
  ca: 'el la els les de del i en que es com per amb una un al dels més millor on no ha a als seva seu són l d perquè',
};
/** Languages so close that short texts can be both. The one with more readers comes first. */
const FAMILIES: LangCode[][] = [
  ['id', 'ms'],
  ['da', 'no'],
  ['tr', 'az'],
  ['es', 'pt', 'fr', 'it', 'ro', 'ca'],
];
const KNOWN_WORDS = Object.entries(COMMON_WORDS).map(([code, list]) => [code, new Set(fold(list ?? '').split(' '))] as const);

/**
 * Every word votes: once for each language that has it as a common word, and once for each
 * language that can write its special letters. One foreign name ("Galați") or one word that
 * two languages share ("do") is then outvoted by the rest of the sentence.
 */
function detectLatin(text: string, hint: LangCode): LangCode | undefined {
  const words =
    text
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const votes = new Map<LangCode, number>();
  const vote = (code: LangCode) => votes.set(code, (votes.get(code) ?? 0) + 1);
  for (const word of words) {
    const special = [...word].filter((letter) => /[^\p{ASCII}]/u.test(letter));
    if (special.length > 0)
      for (const [code, alphabet] of Object.entries(LATIN_ALPHABETS)) if (special.every((letter) => alphabet?.includes(letter))) vote(code);
    if (words.length > 1) for (const [code, known] of KNOWN_WORDS) if (known.has(fold(word))) vote(code);
  }
  const most = Math.max(0, ...votes.values());
  const first = [...votes.keys()].filter((code) => votes.get(code) === most);
  if (first.includes(hint)) return hint;
  const byLetter = LATIN_LETTERS.find(([pattern, code]) => first.includes(code) && pattern.test(text))?.[1];
  if (byLetter) return byLetter;
  // Close relatives often tie, because the common words are the same. Any of them beats a guess from outside the family.
  const family = FAMILIES.find((members) => first.every((code) => members.includes(code)));
  if (family && first.length > 1 && most > 1) return family.find((code) => first.includes(code));
  // English is the language that turns up where nobody expected it.
  if (first.includes('en') && most > 1) return 'en';
  // One shared word ("do", "de", "die") is not enough to overrule what we already expect.
  return first.length > 1 || (most < 2 && hint !== 'en') ? undefined : first[0];
}
