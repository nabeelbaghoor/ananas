import { type MeaningIndex, mergeResults, orderResults, type Result, search, type Translation } from '@ananas/core';
import { useEffect, useRef, useState } from 'react';
import { memory } from './memory.ts';
import type { Address } from './state.ts';

export interface SearchState {
  busy: boolean;
  from: string;
  translations: Translation[];
  results: Result[];
  silent: string[];
}

const EMPTY: SearchState = { busy: false, from: 'en', translations: [], results: [], silent: [] };

/** Runs the search and keeps the list in order while results arrive. */
export function useSearch(
  { query, languages }: Address,
  reader: string,
  meaning: MeaningIndex | undefined,
): SearchState & { stop: () => void; again: () => void } {
  const [state, setState] = useState(EMPTY);
  const found = useRef<Result[]>([]);
  const [arrived, setArrived] = useState(0);
  const [round, setRound] = useState(0);
  const abort = useRef<AbortController>(undefined);
  const wanted = languages.join(',');

  // biome-ignore lint/correctness/useExhaustiveDependencies: `round` asks for the same search again
  useEffect(() => {
    found.current = [];
    if (!query) {
      setState(EMPTY);
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    const silent = new Set<string>();
    setState({ ...EMPTY, busy: true });
    const finish = () => setState((now) => ({ ...now, busy: false, silent: [...silent] }));

    search(
      { query, languages: wanted.split(',') },
      {
        signal: controller.signal,
        memory,
        // "same" means the Ananas server is also the one serving this page, as in docker-compose.yml.
        server: import.meta.env.VITE_SERVER === 'same' ? location.origin : import.meta.env.VITE_SERVER,
        dataUrl: new URL('.', location.href.split('#')[0]).href,
        onEvent(event) {
          if (controller.signal.aborted) return;
          if (event.type === 'translations') {
            const from = event.translations.find((item) => item.via === 'original' && item.confidence === 1)?.lang ?? reader;
            setState((now) => ({ ...now, from, translations: event.translations }));
          } else if (event.type === 'results') {
            found.current.push(...event.results);
            setArrived((count) => count + 1);
          } else if (event.type === 'failure') silent.add(event.source);
        },
      },
    ).then(finish, () => {
      if (abort.current === controller) finish();
    });
    return () => controller.abort();
  }, [query, wanted, reader, round]);

  // Putting results in order is separate from finding them: it also runs when the model gets ready.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `arrived` says that `found` has changed
  useEffect(() => {
    if (found.current.length === 0) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const merged = mergeResults(found.current, reader);
      const order = wanted.split(',');
      const show = (results: Result[]) => !stale && setState((now) => ({ ...now, results }));
      if (!meaning) return show(orderResults(merged, order));
      try {
        show(orderResults(merged, order, await meaning.similarities(query, state.translations, merged)));
      } catch {
        show(orderResults(merged, order));
      }
    }, 150);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [arrived, meaning, query, reader, wanted, state.translations]);

  return { ...state, stop: () => abort.current?.abort(), again: () => setRound((count) => count + 1) };
}
