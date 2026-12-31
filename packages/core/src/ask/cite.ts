import { similarity } from '../rank/embed.ts';
import type { Embedder } from '../types.ts';
import { size } from './passages.ts';
import type { Reference } from './types.ts';

/**
 * From here on, a paragraph says what the sentence says. In our tests sentences reached 0.45 to
 * 0.72 with the paragraph they came from, and up to 0.52 with one that is only about the same thing.
 */
const SAME_MEANING = 0.53;
/** Years and amounts are the easiest thing to get wrong, and they look the same in every language. */
const NUMBERS = 0.08;
/** A second source gets its number too when it fits nearly as well as the best one. */
const ALSO = 0.03;
const MOST_PER_SENTENCE = 2;
/** "Yes, you can." needs no source. */
const SHORTEST = 28;

/**
 * Puts the number of the source behind every sentence that a source supports.
 *
 * Small models forget to do this, or make the numbers up. So they only write, and we compare each
 * sentence with everything they were given to read. That works across languages, because the model
 * that compares them knows what they mean. A sentence without a number is what the writer knows by itself.
 */
export async function cite(text: string, references: Reference[], embedder: Embedder): Promise<string> {
  const paragraphs = references.flatMap(({ result, text: body }, i) =>
    body.split('\n').map((paragraph) => ({
      number: i + 1,
      paragraph,
      digits: numbersIn(paragraph),
      toCompare: `${result.title}. ${paragraph}`.slice(0, 700),
    })),
  );
  const parts = splitSentences(text);
  const sentences = parts.filter(isStatement);
  if (paragraphs.length === 0 || sentences.length === 0) return text;
  const vectors = await embedder.embed([...paragraphs.map((item) => item.toCompare), ...sentences.map(clean)]);
  const cited = new Map(
    sentences.map((sentence, s) => {
      const vector = vectors[paragraphs.length + s] as Float32Array;
      const digits = numbersIn(sentence);
      const best = new Map<number, number>();
      paragraphs.forEach((item, p) => {
        const shared = digits.filter((digit) => item.digits.includes(digit)).length;
        const bonus = digits.length === 0 ? 0 : shared > 0 ? NUMBERS : -NUMBERS;
        const score = similarity(vector, vectors[p] as Float32Array) + bonus;
        if (score > (best.get(item.number) ?? 0)) best.set(item.number, score);
      });
      const sorted = [...best].sort((a, b) => b[1] - a[1]);
      const top = sorted[0]?.[1] ?? 0;
      const numbers =
        top < SAME_MEANING ? [] : sorted.filter(([, score]) => score >= Math.max(SAME_MEANING, top - ALSO)).slice(0, MOST_PER_SENTENCE);
      return [sentence, numbers.map(([number]) => `[${number}]`).join('')] as const;
    }),
  );
  return parts.map((part) => part.replace(/\s*$/, (space) => `${cited.get(part) ?? ''}${space}`)).join('');
}

/** All of the text, cut after every sentence and every line, so that joining the parts gives the text again. */
export function splitSentences(text: string): string[] {
  const lines = text.split(/(?<=\n)/);
  if (!('Segmenter' in Intl)) return lines;
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' });
  return lines.flatMap((line) => {
    const parts: string[] = [];
    for (const { segment } of segmenter.segment(line)) {
      // "1." and "z. B." are not the end of a sentence.
      const last = parts.at(-1);
      if (last !== undefined && size(last.trim()) < 12) parts[parts.length - 1] = last + segment;
      else parts.push(segment);
    }
    return parts;
  });
}

const clean = (sentence: string) => sentence.replace(/[*#`]|^\s*(?:[-•]|\d+[.)])\s+/g, '').trim();
const isStatement = (part: string) => !/^\s*#|:\**\s*$/.test(part) && size(clean(part)) >= SHORTEST;

/** Numbers with two digits or more, written the same way whatever the script: "3.776", "3,776" and "۳۷۷۶" are one number. */
function numbersIn(text: string): string[] {
  const plain = text.replace(/\p{Nd}/gu, (digit) => String(digitValue(digit)));
  return [...plain.matchAll(/\d+(?:[.,\u00a0\u202f]\d{3})*/g)]
    .map(([number]) => number.replace(/\D/g, ''))
    .filter((number) => number.length > 1);
}

/** Every script keeps its ten digits in a row, so the zero is the first one in that row. */
function digitValue(digit: string): number {
  const point = digit.codePointAt(0) as number;
  if (point < 128) return point - 48;
  let zero = point;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && point - zero < 9) zero--;
  return point - zero;
}
