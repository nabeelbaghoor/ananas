import { COMMON_WORDS } from '../detect.ts';
import type { LangCode, Result, Translation } from '../types.ts';

/**
 * How much of the question is in a result, by its words. Used until the model is there.
 *
 * Every source answers with its best match, even when it has nothing: a forum for programmers
 * still has a "first result" for "how to make soap". The position in its list cannot tell us
 * that. The words can: a result that shares none of them is hardly ever an answer.
 *
 * Each result is compared with the question in its own language, and with the question as it
 * was typed, because names are written the same in many languages.
 */
export function wordMatch(result: Pick<Result, 'title' | 'snippet' | 'lang' | 'alsoIn'>, questions: Questions): number {
  const { title, snippet, lang, alsoIn } = result;
  return Math.max(
    match(title, snippet, lang, questions.in(lang)),
    match(title, snippet, lang, questions.typed),
    // The same article in another language counts too: "Rêve" is a good answer when "Dream" is one.
    ...alsoIn.map((other) => match(other.title, undefined, other.lang, questions.in(other.lang))),
  );
}

/** A word that is only in the description says less than one in the title. */
const IN_SNIPPET = 0.6;
/** What it is worth when the title is nearly the question itself, and when it is about nothing else. */
const EXACT = 0.2;
const FOCUS = 0.2;

function match(title: string, snippet: string | undefined, lang: LangCode, question: Question | undefined): number {
  if (!question || question.important.length === 0) return 0;
  const inTitle = finder(title);
  const inSnippet = finder(snippet ?? '');
  let points = 0;
  let found = 0;
  for (const word of question.important) {
    if (inTitle(word)) {
      points++;
      found++;
    } else if (inSnippet(word)) points += IN_SNIPPET;
  }
  const share = points / question.important.length;
  if (found === 0) return share * (1 - EXACT - FOCUS);
  const exact = question.all.filter(inTitle).length / question.all.length;
  const focus = Math.min(1, found / importantWords(title, lang).length);
  return share * (1 - EXACT - FOCUS + EXACT * exact + FOCUS * focus);
}

interface Question {
  all: string[];
  important: string[];
}

/** The words of the question, in every language it was translated into. */
export class Questions {
  typed: Question | undefined;
  #questions = new Map<LangCode, Question>();

  constructor(translations: Translation[]) {
    for (const { lang, text } of new Map(translations.map((item) => [item.lang, item])).values())
      this.#questions.set(lang, { all: [...new Set(words(text, lang))], important: importantWords(text, lang) });
    const original = translations.find((item) => item.via === 'original' && item.confidence === 1);
    this.typed = original && this.in(original.lang);
  }

  in(lang: LangCode): Question | undefined {
    return this.#questions.get(lang);
  }
}

/** "how do heat pumps work" is about "heat" and "pumps". When there are only small words, they are the question. */
export function importantWords(text: string, lang: LangCode): string[] {
  const all = [...new Set(words(text, lang))];
  const small = smallWords(lang);
  const important = all.filter((word) => !small.has(word) && (word.length > 1 || UNSPACED.test(word)) && !ONLY_GRAMMAR.test(word));
  return important.length > 0 ? important : all;
}

/** Scripts that are written without spaces between words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** Japanese writes its endings and small words in hiragana, and what a sentence is about mostly in other letters. */
const ONLY_GRAMMAR = /^\p{Script=Hiragana}+$/u;

function words(text: string, lang: LangCode): string[] {
  const clean = simplify(text);
  if (UNSPACED.test(clean)) return segment(clean, lang);
  return clean.match(/[\p{L}\p{M}\p{N}]+/gu)?.map(bare) ?? [];
}

const segmenters = new Map<LangCode, Intl.Segmenter>();
function segment(text: string, lang: LangCode): string[] {
  // Firefox before 2024 cannot do this. Then every letter is a word, which is close enough for Chinese.
  if (!('Segmenter' in Intl)) return [...text].filter((letter) => /[\p{L}\p{N}]/u.test(letter));
  let segmenter = segmenters.get(lang);
  if (!segmenter) {
    segmenter = new Intl.Segmenter(lang, { granularity: 'word' });
    segmenters.set(lang, segmenter);
  }
  return [...segmenter.segment(text)].filter((part) => part.isWordLike).map((part) => part.segment);
}

/** Lower case, without accents and without the spelling differences that people ignore when they type. */
function simplify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىی]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ة/g, 'ه')
    .replace(/ı/g, 'i')
    .replace(/ß/g, 'ss');
}

/**
 * Arabic writes "the" and "and" as part of the word. Korean adds endings to it, and those are
 * easier to compare letter by letter, so its syllables are taken apart.
 */
function bare(word: string): string {
  if (/^\p{Script=Arabic}/u.test(word)) return word.replace(/^و?ال(?=.{3})/u, '');
  return /\p{Script=Hangul}/u.test(word) ? word.normalize('NFD') : word;
}

function finder(text: string): (term: string) => boolean {
  const clean = simplify(text);
  const list = [...new Set(clean.match(/[\p{L}\p{M}\p{N}]+/gu)?.map(bare))];
  return (term) => (UNSPACED.test(term) ? clean.includes(term) : list.some((word) => sameWord(term, word)));
}

/** The same word with another ending: dream and dreaming, tomatoes and tomato, мыло and мыла, Seife and Seifen. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (short.length < 3) return false;
  // Tea is in teas, but not in team. Three letters are much longer words in Arabic or Hindi.
  if (short.length === 3 && /^[a-z]+$/.test(short)) return long === `${short}s`;
  let shared = 0;
  while (shared < short.length && short[shared] === long[shared]) shared++;
  if (shared === short.length) return short.length >= long.length / 2;
  if (shared >= 3 && shared >= short.length * 0.6 && long.length - shared <= 3) return true;
  // German and its neighbours write several words as one: Kernseife, Seifenkiste.
  return short === a && a.length >= 5 && long.includes(a);
}

const small = new Map<LangCode, Set<string>>();
function smallWords(lang: LangCode): Set<string> {
  let set = small.get(lang);
  if (!set) {
    const list = `${COMMON_WORDS[lang] ?? ''} ${QUESTION_WORDS[lang] ?? ''}`;
    set = new Set(list.split(' ').map((word) => bare(simplify(word))));
    small.set(lang, set);
  }
  return set;
}

/** Words that ask, connect, or go with everything ("make", "work"). They do not say what the question is about. */
const QUESTION_WORDS: Partial<Record<LangCode, string>> = {
  en: 'i we you they he she my me us do does did when which who can could should would will much many there their them some any so if than then get have about vs make makes making made work works working use using way ways prepare',
  es: 'qué cómo cuál cuáles cuándo cuánto cuánta dónde quién mi me nos nosotros hay puedo puede debo hacer ser está están muy si o e u hago funciona funcionan usar mejores preparar',
  fr: 'pourquoi quand quelle quels quelles où je tu nous vous ils elle elles on mon ma mes me te faire peut faut ne ou si est ce sont être avoir très fabriquer fonctionne fonctionnent marche utiliser préparer',
  de: 'warum wann welche welcher welches wo wer wir ich du er sie ihr man mein mir mich kann hilft gegen oder wenn macht machen haben hat werden herstellt herstellen funktioniert funktionieren geht zubereiten zubereitet',
  pt: 'quando qual quais quanto onde quem eu você nós meu minha fazer ser está ou se porque quê funciona funcionam fazemos preparar',
  it: 'perché quando quale quali quanto chi io noi tu mio mia fare essere ho o se cosa ci funziona funzionano fanno preparare',
  nl: 'waarom wanneer welke wie ik we wij je jij mijn kan doen of als hoeveel werkt werken maak maken maakt',
  id: 'mengapa kenapa kapan mana siapa saya kami kita anda buat membuat atau jika berapa bagaimana bekerja kerja',
  ms: 'mengapa kenapa bila mana siapa saya kami kita anda buat membuat atau jika berapa bagaimana berfungsi',
  tr: 'neden niçin niye zaman hangi kim ben biz siz mi mı mu mü yapılır yapmak veya eğer kaç çalışır nasıl hazırlanır',
  vi: 'tại sao vì khi nào ở đâu ai tôi chúng ta bạn làm thế cách là và của cho có không được những các một với để trong hoạt động',
  pl: 'dlaczego kiedy który która które kto ja my mój mi czy lub jeśli ile zrobić robić działa działają przygotować',
  cs: 'proč kdy který která které kdo já my můj mi jestli nebo když kolik dělat udělat funguje fungují vyrobit',
  ro: 'când care unde cine eu noi meu mea face sau dacă cât funcționează faci',
  hu: 'miért mikor melyik ki én mi vagy ha mennyi lehet kell működik működnek készíteni',
  sv: 'varför när vilken vilka vem jag vi man min mig kan göra eller om gör fungerar',
  da: 'hvorfor hvornår hvilken hvem jeg vi man min mig kan gøre eller hvis virker fungerer laver',
  no: 'hvorfor når hvilken hvem jeg vi man min meg kan gjøre eller hvis virker fungerer lager',
  fi: 'miksi milloin mikä missä kuka minä me tai jos voi tehdä toimii toimivat',
  ru: 'и в на с по из за от до для к о у что как почему когда где кто какой какая какие ли это мы я вы он она они мне нас нам наш мой быть есть если или не сделать делать можно лучший лучшие лучше чем самый работает работают делают приготовить готовить',
  uk: 'і й в у на з по із за від до для к о що як чому коли де хто який яка які чи це ми я ви він вона вони мені нас нам мій бути є якщо або не зробити робити можна найкращий краще ніж працює працюють приготувати',
  bg: 'и в на с със по из за от до що как защо кога къде кой коя кои какво ли това ние аз вие той тя те ми ни е са да се ако или не най добър',
  sr: 'и у на са по из за од до шта како зашто када где ко који која које ли то ми ја ви он она они је су да се ако или не најбољи zašto kada ko mi ja vi ili ako',
  el: 'και σε στο στη στον στην με από για ο η το οι τα τον την του της των ένα μια πώς γιατί πότε πού ποιος ποια ποιο τι είναι να θα δεν αν ή μας μου εμείς κάνω καλύτερο λειτουργεί λειτουργούν φτιάξω',
  ar: 'في من على إلى عن مع ما ماذا لماذا كيف متى أين هل هو هي هذا هذه أن إن التي الذي كيفية نحن أنا لا أو كل عند أفضل بعد قبل بين كان صنع عمل يعمل تعمل طريقة تحضير',
  fa: 'در از به با برای و که این آن چرا چگونه چطور کی کجا چه آیا است هست ما من شما را می نمی یا تا بهترین کنیم کردن شود کار کند ساخت',
  ur: 'میں سے کو کا کی کے پر اور یہ وہ کیوں کیسے کب کہاں کیا ہے ہیں ہم آپ کریں کرنا کرنے کر طریقہ بنانے بہترین نے تک یا کام کرتے کرتا',
  he: 'של את על עם אל מן כי זה זאת מה איך למה מתי איפה מי האם אנחנו אני הוא היא הם לא או אם יש הכי טוב עובד עובדים להכין לעשות',
  hi: 'में से को का की के पर और यह वह क्यों कैसे कब कहाँ कहां क्या है हैं हम आप करें करना करने कर तरीका बनाएँ बनाएं बनाने बनाना सबसे अच्छा ने तक या लिए काम करते करता करती बनाया',
  mr: 'मध्ये आणि हे ते का कसे कसा कशी केव्हा कधी कुठे काय आहे आहेत आपण मी तुम्ही करावे करणे साठी किंवा सर्वोत्तम',
  bn: 'এর এবং ও এই সেই কেন কিভাবে কীভাবে কখন কোথায় কি কী হয় আমরা আমি আপনি করা করতে জন্য থেকে বা সেরা কাজ করে',
  ta: 'மற்றும் இந்த அந்த ஏன் எப்படி எப்போது எங்கே என்ன நாம் நான் நீங்கள் செய்வது சிறந்த ஒரு வேலை',
  te: 'మరియు ఈ ఆ ఎందుకు ఎలా ఎప్పుడు ఎక్కడ ఏమి మనం నేను మీరు చేయడం ఉత్తమ ఒక',
  ko: '왜 어떻게 언제 어디 누가 무엇 뭐 우리는 우리가 우리 나는 내가 하는 하기 만드는 만들기 방법 법 및 그 이 저 가장 좋은 위한 있는 수 더 작동 원리',
  ja: 'の は が を に で と も へ や か な だ です ます する した して いる ある ない なぜ どうして どう いつ どこ 誰 何 私 たち 私たち 方 方法 作り 作る こと もの ため から まで より よう でしょう う 見る 良い 最高 仕組み 理由 作り方 やり方 仕方 使い方 選び方 淹れ方 淹',
  zh: '的 了 在 是 我 我们 你 他 她 它 们 吗 呢 和 与 或 为什么 为 什么 如何 怎么 怎样 何时 什么时候 哪里 谁 会 能 可以 要 做 制作 有 被 把 对 最好 最 好 更 工作 原理 方法 办法',
  th: 'ที่ และ ใน ของ เป็น คือ ทำไม อย่างไร ยังไง เมื่อไหร่ ที่ไหน ใคร อะไร เรา ฉัน คุณ ได้ ให้ กับ วิธี ทำ การ หรือ ถ้า ดี สุด จะ มี ไม่',
  az: 'niyə nə vaxt hansı kim biz mən siz etmək və ya əgər',
  sw: 'kwa nini lini wapi nani mimi sisi wewe au kama kufanya kutengeneza',
  ca: 'perquè quan quin quina qui jo nosaltres meu fer ser o si',
};
