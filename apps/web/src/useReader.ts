import { browserPairStatus, createContext, myMemoryTranslator, openBrowserPair, type Result } from '@ananas/core';
import { useCallback, useEffect, useState } from 'react';
import { memory as savedTranslations } from './memory.ts';

export interface Readable {
  title: string;
  snippet?: string;
}

/** Translations of results by "reader language, then text", kept for the whole visit. */
const memory = new Map<string, string>();
const key = (reader: string, text: string) => `${reader}|${text}`;

/** The free service allows about 5,000 characters a day, so without a browser translator only the first titles are translated. */
const TITLES_WITHOUT_BROWSER = 8;

/** Waits until somebody can see the result. Lists that do not mark their items count as visible. */
function onScreen(id: string, signal: AbortSignal): Promise<void> {
  const element = document.querySelector(`[data-result="${CSS.escape(id)}"]`);
  if (!element) return Promise.resolve();
  return new Promise((resolve) => {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(element);
    signal.addEventListener('abort', () => observer.disconnect());
  });
}

/**
 * Makes results readable in the reader's own language.
 * Best case the browser does it on the device. Otherwise the first few titles go to MyMemory, once
 * `settled` says that the order will not change any more and only when somebody can see them.
 */
export function useReader(results: Result[], reader: string, settled = true) {
  const [, refresh] = useState(0);
  const [missingPacks, setMissingPacks] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [round, setRound] = useState(0);
  const foreign = results.filter((result) => result.lang !== reader).slice(0, 40);
  const signature = foreign.map((result) => result.id).join();

  // biome-ignore lint/correctness/useExhaustiveDependencies: `signature` stands for `foreign`, `round` for new language packs
  useEffect(() => {
    let stale = false;
    const left = new AbortController();
    const languages = [...new Set(foreign.map((result) => result.lang))];
    void (async () => {
      const status = new Map(await Promise.all(languages.map(async (lang) => [lang, await browserPairStatus(lang, reader)] as const)));
      if (stale) return;
      setMissingPacks(languages.filter((lang) => status.get(lang) === 'download'));
      await Promise.all(
        languages
          .filter((lang) => status.get(lang) === 'ready')
          .map(async (lang) => {
            const handle = await openBrowserPair(lang, reader);
            for (const result of foreign.filter((item) => item.lang === lang)) {
              for (const text of [result.title, result.snippet]) {
                if (stale || !text || memory.has(key(reader, text))) continue;
                memory.set(key(reader, text), await handle.translate(text));
              }
              if (!stale) refresh((count) => count + 1);
            }
          }),
      ).catch(() => {});
      // The last results are put in order a moment after the search ends.
      if (settled) await new Promise((resolve) => setTimeout(resolve, 400));
      if (!settled || stale) return;
      const ctx = createContext({ memory: savedTranslations, signal: left.signal });
      const rest = foreign
        .slice(0, TITLES_WITHOUT_BROWSER)
        .filter((item) => status.get(item.lang) !== 'ready' && !memory.has(key(reader, item.title)));
      for (const item of rest) {
        void onScreen(item.id, left.signal).then(async () => {
          const [answer] = await myMemoryTranslator.translate(item.title, item.lang, [reader], ctx);
          if (!answer) return;
          memory.set(key(reader, item.title), answer.text);
          refresh((count) => count + 1);
        });
      }
    })();
    return () => {
      stale = true;
      left.abort();
    };
  }, [signature, reader, round, settled]);

  /** Has to be called from a click, or the browser refuses the download. */
  const getPacks = useCallback(async () => {
    setLoading(true);
    await Promise.allSettled(missingPacks.map((lang) => openBrowserPair(lang, reader)));
    setLoading(false);
    setMissingPacks([]);
    for (const stored of [...memory.keys()]) if (stored.startsWith(`${reader}|`)) memory.delete(stored);
    setRound((count) => count + 1);
  }, [missingPacks, reader]);

  const read = (result: Result): Readable | undefined => {
    if (result.lang === reader) return undefined;
    const title = memory.get(key(reader, result.title));
    return title ? { title, snippet: result.snippet && memory.get(key(reader, result.snippet)) } : undefined;
  };
  return { read, missingPacks, getPacks, loading };
}
