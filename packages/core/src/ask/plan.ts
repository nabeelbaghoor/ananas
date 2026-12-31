import { getLanguage } from '../languages.ts';
import { importantWords } from '../rank/words.ts';
import type { LangCode } from '../types.ts';
import type { ChatMessage, Plan, Turn, Writer } from './types.ts';

/** More articles than this make people wait and rarely help. */
const MOST_TITLES = 2;

const TASK = `You help a chat assistant look things up. First decide whether the last message asks for facts.
If it does, write in English:
look up: yes
title: the title of the encyclopedia article that has the answer, 1 to 4 words, usually just the thing it is about
search: what to type into a search engine, 2 to 6 words
Write a second title only when the message is about two different things.
If it does not (a greeting, thanks, a question about you, something to write, translate, change or calculate) write only:
look up: no`;

function beforeThat(question: string, answer: string): string {
  return `(Earlier question: ${question}\nEarlier answer: ${answer})\n\nNew message: `;
}

/** Small models follow examples much better than rules. Not all of them are in English, because the messages will not be either. */
const EXAMPLES: [message: string, plan: string][] = [
  ['Why do cats purr?', 'look up: yes\ntitle: Purr\nsearch: why cats purr'],
  ['Hello! Who are you and what can you do?', 'look up: no'],
  ['Was ist gesünder, grüner Tee oder Kaffee?', 'look up: yes\ntitle: Green tea\ntitle: Coffee\nsearch: green tea or coffee health'],
  ['¿Por qué son tan caras las casas en Canadá?', 'look up: yes\ntitle: Housing in Canada\nsearch: Canada house prices reasons'],
  [
    `${beforeThat('What do people drink in Turkey?', 'Mostly black tea, often several glasses a day.')}and in Brazil?`,
    'look up: yes\ntitle: Drinks in Brazil\nsearch: what people drink in Brazil',
  ],
  ['Write a birthday message for my grandmother', 'look up: no'],
  ['How do I get wine stains out of a carpet?', 'look up: yes\ntitle: Stain removal\nsearch: remove red wine stain carpet'],
];

export function planMessages(question: string, earlier: Turn[]): ChatMessage[] {
  const last = earlier.at(-1);
  const before = last ? beforeThat(last.question, plain(last.answer).slice(0, 200)) : '';
  return [
    { role: 'system', content: TASK },
    ...EXAMPLES.flatMap(([user, assistant]): ChatMessage[] => [
      { role: 'user', content: user },
      { role: 'assistant', content: assistant },
    ]),
    { role: 'user', content: before + question },
  ];
}

/** Reads what the model wrote. Returns nothing when it did not keep to the form. */
export function readPlan(text: string): Plan | undefined {
  if (/^\W*look up\W*no\b/i.test(text)) return { titles: [] };
  const read = (name: string) =>
    [...text.matchAll(new RegExp(`^\\W*${name}\\s*[:：]\\s*(.+)$`, 'gim'))]
      .map((match) => (match[1] as string).replace(/^["“«]+|["”».]+$/g, '').trim())
      .filter((value) => value.length > 0 && value.length <= 80);
  const titles = [...new Set(read('title'))].slice(0, MOST_TITLES);
  const [words] = read('search');
  return titles.length > 0 || words ? { titles: titles.length > 0 ? titles : [words as string], words } : undefined;
}

/** Without a model the important words of the question have to do. */
export function planWithoutModel(question: string, lang: LangCode): Plan {
  return { titles: [searchWords(question, lang)] };
}

/** "¿Por qué es salado el mar?" is about "salado mar". The words stay as they were typed, with their accents and capitals. */
export function searchWords(question: string, lang: LangCode): string {
  const important = importantWords(question, lang).slice(0, 6);
  const typed = question.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const kept = typed.filter((word) => importantWords(word, lang).some((part) => important.includes(part)));
  // Chinese, Japanese and Thai do not put spaces between words, so there the parts are all we have.
  return (typed.length > 2 ? kept : important).join(' ') || question;
}

export async function makePlan(
  question: string,
  earlier: Turn[],
  lang: LangCode,
  writer: Writer | undefined,
  signal?: AbortSignal,
): Promise<Plan> {
  if (!writer) return planWithoutModel(question, lang);
  const text = await writer.write(planMessages(question, earlier), { maxTokens: 60, signal });
  return readPlan(text) ?? { titles: [question] };
}

/** An answer without its marks, for reading it back to the model. */
export const plain = (answer: string) => answer.replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '').replace(/[*#`]/g, '');

/** For prompts: "Korean", or a description that also fits languages we do not know. */
export const languageForModel = (lang: LangCode) =>
  // English is also what we get for a language we cannot recognise. Then only the question can tell.
  lang === 'en' ? 'English, or in the language of the question if that is another one' : getLanguage(lang).english;
