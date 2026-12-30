import { within } from '../http.ts';
import type { LangCode, Translation, Translator } from '../types.ts';

/** The parts of the browser's built-in Translator API that we use. */
interface TranslatorHandle {
  translate(text: string): Promise<string>;
}
interface TranslatorApi {
  availability(pair: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(options: { sourceLanguage: string; targetLanguage: string; monitor?: (monitor: EventTarget) => void }): Promise<TranslatorHandle>;
}

const api = (): TranslatorApi | undefined => (globalThis as { Translator?: TranslatorApi }).Translator;
const handles = new Map<string, Promise<TranslatorHandle>>();

/** Some browsers built on Chromium have the API but never answer it. We ask those only once. */
let silent = false;

export function browserCanTranslate(): boolean {
  return api() !== undefined && !silent;
}

/** "ready" can be used now, "download" needs the person to agree to a language pack first. */
export async function browserPairStatus(from: LangCode, to: LangCode): Promise<'ready' | 'download' | 'no'> {
  const translator = api();
  if (!translator || silent) return 'no';
  const question = translator.availability({ sourceLanguage: from, targetLanguage: to });
  try {
    const status = await within(question, 1500);
    if (status === 'available') return 'ready';
    return status === 'downloadable' || status === 'downloading' ? 'download' : 'no';
  } catch {
    silent = true;
    // A slow answer is still an answer: use the translator again once it arrives.
    question.then(
      () => {
        silent = false;
      },
      () => {},
    );
    return 'no';
  }
}

/** Must be called from a click when the language pack still has to be downloaded. */
export function openBrowserPair(from: LangCode, to: LangCode, onProgress?: (share: number) => void): Promise<TranslatorHandle> {
  const key = `${from}>${to}`;
  const existing = handles.get(key);
  if (existing) return existing;
  const translator = api();
  if (!translator) return Promise.reject(new Error('This browser has no built-in translator'));
  const handle = translator.create({
    sourceLanguage: from,
    targetLanguage: to,
    monitor: (monitor) =>
      monitor.addEventListener('downloadprogress', (event) => onProgress?.((event as Event & { loaded?: number }).loaded ?? 0)),
  });
  handles.set(key, handle);
  handle.catch(() => handles.delete(key));
  return handle;
}

/**
 * Chrome and Edge ship a translator that runs on the device: free, private, no limits.
 * We only use language packs that are already there. Nothing is downloaded behind your back.
 */
export const browserTranslator: Translator = {
  id: 'browser',
  async translate(text, from, to) {
    if (!browserCanTranslate()) return [];
    const done = await Promise.allSettled(
      to.map(async (lang): Promise<Translation | undefined> => {
        if ((await browserPairStatus(from, lang)) !== 'ready') return undefined;
        const handle = await openBrowserPair(from, lang);
        return { lang, text: (await handle.translate(text)).trim(), via: 'browser', confidence: 0.95 };
      }),
    );
    return done.flatMap((item) => (item.status === 'fulfilled' && item.value?.text ? [item.value] : []));
  },
};
