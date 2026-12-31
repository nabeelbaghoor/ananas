import type { Embedder, LangCode, Result, SearchOptions, Translation } from '../types.ts';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface WriteOptions {
  maxTokens?: number;
  signal?: AbortSignal;
  /** Called with everything written so far, each time there is more. */
  onText?: (text: string) => void;
}

/** A language model. Anything that can continue a conversation will do. */
export interface Writer {
  id: string;
  write(messages: ChatMessage[], options?: WriteOptions): Promise<string>;
}

/** What to look up for a message. Everything is in English, or in the language of the message when there is no model. */
export interface Plan {
  /** Titles of encyclopedia articles. They are looked up in every language. Empty when there is nothing to look up. */
  titles: string[];
  /** Search words that are closer to what was asked. They make sense without the rest of the conversation. */
  words?: string;
}

/** A page the answer may use, with the parts of it that matter. Its number is its place in the list, starting at 1. */
export interface Reference {
  result: Result;
  text: string;
  /** How well its best paragraph fits the question. */
  score: number;
}

export interface Turn {
  question: string;
  answer: string;
}

export interface AskRequest {
  question: string;
  /** What was said before, oldest first. */
  earlier?: Turn[];
  /** Languages to search. */
  languages: LangCode[];
}

export type AskEvent =
  | { type: 'plan'; plan: Plan }
  | { type: 'translations'; translations: Translation[] }
  | { type: 'reading'; pages: Result[] }
  | { type: 'references'; references: Reference[] }
  | { type: 'text'; text: string };

export interface AskOptions extends Omit<SearchOptions, 'onEvent' | 'embedder'> {
  /** Without one there is no written answer, only the references. */
  writer?: Writer;
  /** Finds the right paragraphs by meaning. Without one, words are compared. */
  embedder?: Embedder;
  onEvent?: (event: AskEvent) => void;
  now?: Date;
}

export interface AskResponse {
  /** The language of the question. */
  from: LangCode;
  plan: Plan;
  translations: Translation[];
  references: Reference[];
  text: string;
}
