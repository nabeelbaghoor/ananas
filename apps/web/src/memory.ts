import type { TranslationMemory } from '@ananas/core';

const KEY = 'ananas.translations';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const MOST = 1500;

type Entry = [key: string, known: ReturnType<TranslationMemory['get']>, saved: number];

/**
 * Translations of the last week, in this browser and nowhere else. MyMemory gives everybody
 * behind one address the same few thousand characters a day, so nothing is asked twice.
 */
export function browserMemory(storage: Pick<Storage, 'getItem' | 'setItem'>, now = Date.now): TranslationMemory {
  const read = (): Map<string, Entry> => {
    try {
      const entries = JSON.parse(storage.getItem(KEY) ?? '[]') as Entry[];
      return new Map(entries.filter(([, , saved]) => now() - saved < WEEK).map((entry) => [entry[0], entry]));
    } catch {
      return new Map();
    }
  };
  const entries = read();
  let waiting = false;
  const save = () => {
    waiting = false;
    // Another tab may have saved something since we looked.
    const all = [...new Map([...read(), ...entries]).values()].sort((a, b) => a[2] - b[2]);
    try {
      storage.setItem(KEY, JSON.stringify(all.slice(-MOST)));
    } catch {
      // No room or not allowed. Then they are only remembered until the page is closed.
    }
  };
  return {
    get: (key) => {
      const entry = entries.get(key);
      return entry && now() - entry[2] < WEEK ? entry[1] : undefined;
    },
    set(key, known) {
      entries.set(key, [key, known, now()]);
      // A search brings many at once. They are written together.
      if (!waiting) setTimeout(save, 300);
      waiting = true;
    },
  };
}

/** Some browsers throw when a page only touches localStorage, for example with all cookies blocked. */
const nothing = { getItem: () => null, setItem: () => {} };
const storage = () => {
  try {
    return localStorage;
  } catch {
    return nothing;
  }
};
export const memory = browserMemory(storage());
