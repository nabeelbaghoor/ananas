import { getLanguage } from '../languages.ts';
import type { LangCode } from '../types.ts';
import { languageForModel, plain } from './plan.ts';
import type { ChatMessage, Reference, Turn } from './types.ts';

/** How much of the conversation the model gets to see. */
const TURNS = 3;

export function answerMessages(question: string, earlier: Turn[], references: Reference[], lang: LangCode, now: Date): ChatMessage[] {
  const today = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const language = languageForModel(lang);
  const system = [
    'You are Ananas, a friendly assistant that reads the web in many languages and explains things in simple words.',
    `Write in ${language}.`,
    'Start with the answer itself, in one sentence. Then explain it in one or two short paragraphs, or a short list if that is clearer.',
    'Never invent facts.',
    // Next to sources the model would weave the date into its answer.
    references.length === 0 ? `(If it matters: today is ${today}.)` : '',
  ].join(' ');
  const sources = references.map(({ result, text }) => {
    const facts = [getLanguage(result.lang).english, host(result.url), result.date?.slice(0, 10)].filter(Boolean).join(', ');
    return `### ${result.title} (${facts})\n${text}`;
  });
  if (sources.length === 0) {
    const before = earlier.slice(-TURNS).flatMap((turn): ChatMessage[] => [
      { role: 'user', content: turn.question },
      { role: 'assistant', content: plain(turn.answer).slice(0, 800) },
    ]);
    return [{ role: 'system', content: system }, ...before, { role: 'user', content: question }];
  }
  // "And in Turkey?" needs the question before it. The whole answer before it would only be copied.
  const last = earlier.at(-1);
  const before = last
    ? `(Before this I asked: "${last.question}" You said: "${plain(last.answer).split('\n')[0]?.slice(0, 160)}")\n\n`
    : '';
  // The question comes after the sources. Small models forget what they read a thousand words ago.
  const content = `Here is what I found about it:\n\n${sources.join('\n\n')}\n\n---\n${before}${question}\n\n(Use what I found where it helps. Names, dates and numbers must come from it. If it does not answer the question, answer from what you know. Leave out what is not about the question, and do not talk about the sources. Keep it short. Write in ${language}.)`;
  return [
    { role: 'system', content: system },
    { role: 'user', content },
  ];
}

export const host = (url: string) => new URL(url).host.replace(/^www\./, '');

/** Only the text. The numbers of the sources are ours to add, see cite.ts. */
export const tidyAnswer = (text: string) =>
  text
    .replace(/<\/?think>/g, '')
    .replace(/\s*\[\d+(?:\s*[,،、]\s*\d+)*\]/g, '')
    .trim();

/** The numbers used in an answer, in the order they appear. */
export function usedReferences(text: string): number[] {
  return [...new Set([...text.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1])))];
}

/**
 * Small models can get stuck and write the same thing again and again. Returns where the first
 * round ends, or nothing when the text is fine.
 */
export function stuckAt(text: string): number | undefined {
  const again = repeatedLine(text);
  if (again !== undefined) return again;
  const end = text.slice(-400);
  for (let length = 2; length <= 130; length++) {
    const unit = end.slice(-length);
    if (!/[\p{L}\p{N}]/u.test(unit)) continue;
    const rounds = Math.max(3, Math.ceil(60 / length));
    if (length * rounds > end.length || !end.endsWith(unit.repeat(rounds))) continue;
    let start = text.length - length;
    while (start >= length && text.slice(start - length, start) === unit) start -= length;
    return start + length;
  }
  return undefined;
}

/** Where a long line starts that was there before, word for word. */
function repeatedLine(text: string): number | undefined {
  const seen = new Set<string>();
  let start = 0;
  // The last line is still being written.
  for (const line of text.split('\n').slice(0, -1)) {
    if (line.trim().length >= 60 && seen.has(line)) return start;
    seen.add(line);
    start += line.length + 1;
  }
  return undefined;
}
