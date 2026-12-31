import { detectLanguage } from '../detect.ts';
import { createContext } from '../http.ts';
import { DEFAULT_LANGUAGES } from '../languages.ts';
import { MeaningIndex } from '../rank/embed.ts';
import { orderResults } from '../rank/order.ts';
import { search } from '../search.ts';
import { SOURCES } from '../sources/index.ts';
import { browserTranslator } from '../translate/browser.ts';
import { myMemoryTranslator } from '../translate/mymemory.ts';
import { wikipediaTranslator } from '../translate/wikipedia.ts';
import type { Kind, LangCode, Result, Translation } from '../types.ts';
import { answerMessages, stuckAt, tidyAnswer } from './answer.ts';
import { cite } from './cite.ts';
import {
  articlesToRead,
  FOR_A_MODEL,
  FOR_PEOPLE,
  paragraphs,
  pickReferences,
  readArticle,
  type Scored,
  scoreParagraphs,
  withQuestion,
} from './passages.ts';
import { makePlan, searchWords } from './plan.ts';
import { knownWords, modelTranslator, wordByWord, wordByWordWhereModelsFail } from './translate.ts';
import type { AskEvent, AskOptions, AskRequest, AskResponse, Writer } from './types.ts';

/** Apps, books and code say little in their descriptions, so they are poor material for an answer. */
const KINDS: Kind[] = ['web', 'reference', 'news', 'papers', 'questions'];
/** These only send titles, and there is nothing to read in a title. */
const TITLES_ONLY = ['hacker-news', 'europe-pmc'];
/** Only this many results are looked at. What comes after them is hardly ever about the question. */
const LOOK_AT = 40;
/** search() puts them in order by their words. Only those at the top have their meaning compared. */
const COMPARE = 100;

/**
 * Answers a question from pages in many languages:
 * 1. work out what to look up
 * 2. search for it in every language, with search() like the website does
 * 3. open the best articles and pick the paragraphs that are about the question
 * 4. write the answer in the language of the question
 * 5. put the number of the source behind each statement
 *
 * Steps 1 and 4 need a language model. Without one you get the paragraphs, which is still useful.
 */
export async function ask(request: AskRequest, options: AskOptions = {}): Promise<AskResponse> {
  const { writer, signal } = options;
  const effort = writer ? FOR_A_MODEL : FOR_PEOPLE;
  const emit = options.onEvent ?? (() => {});
  const question = request.question.trim();
  const earlier = request.earlier ?? [];
  const from = detectLanguage(question);
  const response: AskResponse = { from, plan: { titles: [] }, translations: [], references: [], text: '' };
  if (!question) return response;

  const plan = await makePlan(question, earlier, from, writer, signal);
  signal?.throwIfAborted();
  response.plan = plan;
  emit({ type: 'plan', plan });

  if (plan.titles.length > 0) {
    const languages = request.languages.length > 0 ? request.languages : [...DEFAULT_LANGUAGES];
    // "And in Korea?" says nothing without the conversation before it. The search words do.
    const asked = earlier.length > 0 && plan.words ? asTyped(plan.words, 'en') : asTyped(question, from);
    const planned = writer ? 'en' : from;
    const lookups: Lookup[] = plan.titles.map((title) => ({
      query: title,
      from: planned,
      languages: unique([planned, from, ...languages]),
    }));
    // Closer to the question, but only in two languages: translating takes longer than searching.
    if (plan.words && writer) {
      const own = searchWords(question, from);
      const known = from !== 'en' && earlier.length === 0 ? { [from]: own } : {};
      lookups.push({ query: plan.words, from: 'en', languages: ['en', ...Object.keys(known)], known });
    }
    const translated: Translation[][] = [];
    const opened: Result[][] = [];
    const scored = await Promise.all(
      lookups.map((lookup, i) =>
        lookUp(lookup, asked, from, options, (event) => {
          // The strip of words on the page shows the titles. The search words would only repeat them.
          if (event.type === 'translations' && i < plan.titles.length) {
            translated[i] = event.translations;
            response.translations = translated.flat();
            emit({ type: 'translations', translations: response.translations });
          } else if (event.type === 'reading') {
            opened[i] = event.pages;
            emit({ type: 'reading', pages: opened.flat() });
          }
        }),
      ),
    );
    signal?.throwIfAborted();
    response.references = pickReferences(scored.flat(), options.embedder ? 'meaning' : 'words', effort.lettersPerPage);
    emit({ type: 'references', references: response.references });
  }

  if (writer) {
    const messages = answerMessages(question, earlier, response.references, from, options.now ?? new Date());
    response.text = await writeAnswer(writer, messages, signal, (text) => emit({ type: 'text', text }));
    if (options.embedder) {
      response.text = await cite(response.text, response.references, options.embedder);
      emit({ type: 'text', text: response.text });
    }
  }
  return response;
}

interface Lookup {
  query: string;
  from: LangCode;
  languages: LangCode[];
  /** The same query in other languages, as far as we know it. */
  known?: Partial<Record<LangCode, string>>;
}

const unique = (codes: LangCode[]) => [...new Set(codes)];
const asTyped = (text: string, lang: LangCode): Translation => ({ lang, text, via: 'original', confidence: 1 });

async function lookUp(
  { query, from, languages, known = {} }: Lookup,
  asked: Translation,
  reader: LangCode,
  options: AskOptions,
  emit: (event: AskEvent) => void,
): Promise<Scored[]> {
  const { writer, embedder, onEvent: _, now: _now, ...rest } = options;
  const effort = writer ? FOR_A_MODEL : FOR_PEOPLE;
  const translators =
    options.translators ??
    (writer
      ? [knownWords(known), wikipediaTranslator, browserTranslator, wordByWordWhereModelsFail, modelTranslator(writer)]
      : [wikipediaTranslator, browserTranslator, wordByWord, myMemoryTranslator]);
  const found = await search(
    { query, from, languages, kinds: KINDS },
    {
      ...rest,
      sources: options.sources ?? SOURCES.filter((source) => !TITLES_ONLY.includes(source.id)),
      translators,
      onEvent: (event) => {
        if (event.type === 'translations') emit(event);
      },
    },
  );
  const results = await bestFirst(asked, found.translations, found.results, languages, options);

  const articles = articlesToRead(results, reader, effort.articles);
  emit({ type: 'reading', pages: articles.length > 0 ? articles : results.slice(0, 6) });
  const ctx = createContext(options);
  const pages = await Promise.all(
    articles.map(async (result) => ({ result, paragraphs: await readArticle(result, ctx).catch((): string[] => []) })),
  );
  const read = new Set(pages.filter((page) => page.paragraphs.length > 0).map((page) => page.result.id));
  for (const result of results) if (!read.has(result.id)) pages.push({ result, paragraphs: paragraphs(result.snippet ?? '') });
  return scoreParagraphs(asked, found.translations, pages, embedder, query, effort.paragraphsPerPage);
}

async function bestFirst(question: Translation, found: Translation[], all: Result[], languages: LangCode[], options: AskOptions) {
  if (!options.embedder) return all.slice(0, LOOK_AT);
  const results = all.slice(0, COMPARE);
  const similarity = await new MeaningIndex(options.embedder).similarities(question.text, withQuestion(found, question), results);
  return orderResults(results, languages, similarity).slice(0, LOOK_AT);
}

async function writeAnswer(
  writer: Writer,
  messages: Parameters<Writer['write']>[0],
  signal: AbortSignal | undefined,
  onText: (text: string) => void,
): Promise<string> {
  const stuck = new AbortController();
  let last = '';
  const show = (text: string) => {
    if (stuck.signal.aborted) return;
    const end = stuckAt(text);
    last = tidyAnswer(end === undefined ? text : text.slice(0, end));
    onText(last);
    if (end !== undefined) stuck.abort();
  };
  const both = signal ? AbortSignal.any([signal, stuck.signal]) : stuck.signal;
  try {
    show(await writer.write(messages, { maxTokens: 700, signal: both, onText: show }));
  } catch (error) {
    if (!stuck.signal.aborted) throw error;
  }
  return last;
}
