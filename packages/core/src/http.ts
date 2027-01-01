import type { TranslationMemory } from './translate/memory.ts';
import type { Context } from './types.ts';

export class HttpError extends Error {
  status: number;
  constructor(status: number, url: string) {
    super(status === 429 ? 'is busy, try again in a minute' : `answered with status ${status}`);
    this.name = 'HttpError';
    this.status = status;
    this.cause = url;
  }
}

/** Never send more than this many requests to one host at the same time. */
const PER_HOST = 4;
const active = new Map<string, number>();
const waiting = new Map<string, (() => void)[]>();

async function acquire(host: string): Promise<void> {
  const now = active.get(host) ?? 0;
  if (now < PER_HOST) {
    active.set(host, now + 1);
    return;
  }
  await new Promise<void>((resolve) => {
    const queue = waiting.get(host) ?? [];
    queue.push(resolve);
    waiting.set(host, queue);
  });
}

function release(host: string): void {
  const next = waiting.get(host)?.shift();
  if (next) next();
  else active.set(host, Math.max(0, (active.get(host) ?? 1) - 1));
}

export function createContext(options: {
  fetch?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
  server?: string;
  dataUrl?: string;
  memory?: TranslationMemory;
}): Context {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const timeoutMs = options.timeoutMs ?? 9000;
  return {
    signal: options.signal,
    server: options.server,
    dataUrl: options.dataUrl,
    memory: options.memory,
    async fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
      const host = hostOf(url);
      await acquire(host);
      try {
        const timeout = AbortSignal.timeout(timeoutMs);
        const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
        const response = await doFetch(url, { ...init, signal });
        if (!response.ok) throw new HttpError(response.status, url);
        return (await response.json()) as T;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'TimeoutError') throw new Error('took too long to answer');
        throw error;
      } finally {
        release(host);
      }
    },
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'local';
  }
}

/** Build a URL with a query string. Undefined values are skipped. */
export function withParams(base: string, params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined) search.set(key, String(value));
  return `${base}?${search}`;
}

/** Give up on something that never answers. */
export function within<T>(promise: Promise<T>, ms: number, what = 'it'): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} took too long to answer`)), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
