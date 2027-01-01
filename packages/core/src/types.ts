import type { TranslationMemory } from './translate/memory.ts';

/** ISO 639-1 style code used across the project, for example "ko", "ur" or "zh". */
export type LangCode = string;

/** What a result is. The tabs in the web app are built from these. */
export type Kind = 'web' | 'reference' | 'news' | 'apps' | 'papers' | 'code' | 'questions' | 'books';

/** One search query written in one language, plus how we got it. */
export interface Translation {
  lang: LangCode;
  text: string;
  /** Which translator produced it. "original" means it is the text the person typed. */
  via: 'original' | 'wikipedia' | 'browser' | 'mymemory' | (string & {});
  /** 0 to 1. How much we trust this translation. Ranking uses it. */
  confidence: number;
}

/** What a source returns. Sources should not try to rank across languages. */
export interface RawResult {
  title: string;
  url: string;
  snippet?: string;
  /**
   * The language the title is in, when the source is sure. Leave empty to have it read from the
   * title and snippet, but not when the snippet is a list of names or tags: those say nothing.
   */
  lang?: LangCode;
  /** ISO 3166-1 alpha-2, when the source knows it. */
  country?: string;
  date?: string;
  image?: string;
  /** Results that share a concept (a Wikidata id, for example) are grouped into one. */
  concept?: string;
  /** Small extra facts to show, such as "4.6 stars" or "2,104 answers". */
  facts?: string[];
}

export interface Result extends RawResult {
  id: string;
  lang: LangCode;
  kind: Kind;
  source: string;
  /** Position inside the list the source returned, starting at 0. */
  rank: number;
  /** Which query found it. */
  query: Translation;
  /** Same concept or same page in other languages. */
  alsoIn: { lang: LangCode; title: string; url: string }[];
  /** Filled in by ranking. */
  score: number;
  /** Cosine similarity to the query, when ranking by meaning is on. */
  meaning?: number;
}

export interface SourceQuery {
  text: string;
  lang: LangCode;
  limit: number;
}

export interface Context {
  fetchJson<T = unknown>(url: string, init?: RequestInit): Promise<T>;
  signal?: AbortSignal;
  /** Translations from earlier searches. Without one, everything is asked again. */
  memory?: TranslationMemory;
  /** Base address of an Ananas server. Only set when one is running. */
  server?: string;
  /** Where static data files such as the news index live. */
  dataUrl?: string;
}

interface SourceBase {
  id: string;
  name: string;
  kind: Kind;
  homepage: string;
  /** Languages the source can answer in. "any" means it accepts every language. */
  languages: 'any' | LangCode[];
  /** True when the source needs an Ananas server, because it does not allow calls from browsers. */
  needsServer?: boolean;
}

/** Called once per language. Most sources are this kind. */
export interface PerLanguageSource extends SourceBase {
  mode: 'per-language';
  search(query: SourceQuery, ctx: Context): Promise<RawResult[]>;
}

/** Called once with every translation. For sources with tight request limits. */
export interface BatchSource extends SourceBase {
  mode: 'batch';
  search(queries: SourceQuery[], ctx: Context): Promise<RawResult[]>;
}

export type Source = PerLanguageSource | BatchSource;

export interface Translator {
  id: string;
  /**
   * Translate `text` from `from` into each language in `to`.
   * Return only what you are able to translate. Missing languages go to the next translator.
   */
  translate(text: string, from: LangCode, to: LangCode[], ctx: Context): Promise<Translation[]>;
}

export interface Embedder {
  id: string;
  /** Returns one normalised vector per text. */
  embed(texts: string[]): Promise<Float32Array[]>;
}

export type SearchEvent =
  | { type: 'translations'; translations: Translation[] }
  | { type: 'results'; source: string; lang: LangCode | null; results: Result[] }
  | { type: 'failure'; source: string; lang: LangCode | null; message: string }
  | { type: 'done'; results: Result[] };

export interface SearchRequest {
  query: string;
  /** Language the person typed in. Detected when left out. */
  from?: LangCode;
  /** Languages to search. */
  languages: LangCode[];
  /** Only use sources of these kinds. */
  kinds?: Kind[];
  /** Results to ask for, per source and language. */
  limit?: number;
}

export interface SearchOptions {
  sources?: Source[];
  translators?: Translator[];
  embedder?: Embedder;
  memory?: TranslationMemory;
  signal?: AbortSignal;
  server?: string;
  dataUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  onEvent?: (event: SearchEvent) => void;
}

export interface SearchResponse {
  query: string;
  from: LangCode;
  translations: Translation[];
  results: Result[];
  failures: { source: string; lang: LangCode | null; message: string }[];
}
