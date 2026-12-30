import { detectLanguage } from './detect.ts';
import { createContext } from './http.ts';
import { DEFAULT_LANGUAGES } from './languages.ts';
import { MeaningIndex } from './rank/embed.ts';
import { mergeResults } from './rank/merge.ts';
import { orderResults } from './rank/order.ts';
import { SOURCES } from './sources/index.ts';
import { fold, plainText, safeUrl, shorten } from './text.ts';
import { browserTranslator } from './translate/browser.ts';
import { translateQuery } from './translate/chain.ts';
import { myMemoryTranslator } from './translate/mymemory.ts';
import { wikipediaTranslator } from './translate/wikipedia.ts';
import type {
  LangCode,
  RawResult,
  Result,
  SearchOptions,
  SearchRequest,
  SearchResponse,
  Source,
  Translation,
  Translator,
} from './types.ts';

export const DEFAULT_TRANSLATORS: Translator[] = [wikipediaTranslator, browserTranslator, myMemoryTranslator];

/**
 * The whole thing in one function:
 * 1. work out which language the query is in
 * 2. translate the query into every language
 * 3. ask every source, in every language, at the same time
 * 4. fold duplicates together
 * 5. put the best results first, whatever language they are in
 *
 * Pass `onEvent` to show results while they arrive.
 */
export async function search(request: SearchRequest, options: SearchOptions = {}): Promise<SearchResponse> {
  const query = request.query.trim();
  const from = request.from ?? detectLanguage(query);
  const languages = [...new Set([from, ...(request.languages.length > 0 ? request.languages : DEFAULT_LANGUAGES)])];
  const limit = request.limit ?? 6;
  const emit = options.onEvent ?? (() => {});
  const ctx = createContext(options);
  const response: SearchResponse = { query, from, translations: [], results: [], failures: [] };
  if (!query) return response;

  response.translations = await translateQuery(query, from, languages, options.translators ?? DEFAULT_TRANSLATORS, ctx);
  options.signal?.throwIfAborted();
  emit({ type: 'translations', translations: response.translations });

  const sources = (options.sources ?? SOURCES).filter(
    (source) => (!request.kinds || request.kinds.includes(source.kind)) && (!source.needsServer || ctx.server),
  );

  const found: Result[] = [];
  const add = (source: Source, lang: LangCode | null, results: Result[]) => {
    found.push(...results);
    if (results.length > 0) emit({ type: 'results', source: source.id, lang, results });
  };
  const fail = (source: Source, lang: LangCode | null, error: unknown) => {
    if (options.signal?.aborted) return;
    const message = error instanceof Error ? error.message : String(error);
    response.failures.push({ source: source.id, lang, message });
    emit({ type: 'failure', source: source.id, lang, message });
  };

  await Promise.all(
    sources.flatMap((source) => {
      const usable = response.translations.filter((item) => source.languages === 'any' || source.languages.includes(item.lang));
      if (usable.length === 0) return [];
      if (source.mode === 'batch') {
        const queries = usable.map(({ text, lang }) => ({ text, lang, limit }));
        return source.search(queries, ctx).then(
          (raw) => add(source, null, toResults(raw, source, usable[0] as Translation, usable)),
          (error) => fail(source, null, error),
        );
      }
      return usable.map((translation) =>
        source.search({ text: translation.text, lang: translation.lang, limit }, ctx).then(
          (raw) => add(source, translation.lang, toResults(raw, source, translation)),
          (error) => fail(source, translation.lang, error),
        ),
      );
    }),
  );
  options.signal?.throwIfAborted();

  const merged = mergeResults(found, from);
  const similarity = options.embedder
    ? await new MeaningIndex(options.embedder).similarities(query, response.translations, merged)
    : undefined;
  response.results = orderResults(merged, languages, similarity);
  emit({ type: 'done', results: response.results });
  return response;
}

/** Check and complete what a source returned. Anything without a title or a safe link is dropped. */
export function toResults(raw: RawResult[], source: Source, query: Translation, all: Translation[] = [query]): Result[] {
  return raw.flatMap((item, rank): Result[] => {
    const url = safeUrl(item.url);
    const title = plainText(item.title);
    if (!url || !title) return [];
    const snippet = plainText(item.snippet);
    const lang = item.lang ?? detectLanguage(`${title} ${snippet}`, expectedLanguage(url, query.lang));
    return [
      {
        ...item,
        title: shorten(title, 160),
        // Some sites use their title as the description too. Once is enough.
        snippet: fold(snippet) === fold(title) ? undefined : shorten(snippet),
        image: safeUrl(item.image),
        url,
        id: `${source.id}:${url}`,
        lang,
        kind: source.kind,
        source: source.id,
        rank,
        query: all.find((translation) => translation.lang === lang) ?? query,
        alsoIn: [],
        score: 0,
      },
    ];
  });
}

/** A Chinese title found with a Japanese query looks the same as a Japanese one. The address often settles it. */
function expectedLanguage(url: string, searched: LangCode): LangCode {
  return searched === 'ja' && /\.(cn|tw|hk|mo)$/.test(new URL(url).hostname) ? 'zh' : searched;
}
