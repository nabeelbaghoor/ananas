import type { Embedder, Writer } from '@ananas/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FromWorker, ToWorker } from './model.worker.ts';
import workerUrl from './model.worker.ts?worker&url';
import { type ModelKind, WRITER, whatRunsHere } from './models.ts';

export type ModelState =
  | { status: 'checking' }
  | { status: 'off' | 'on' | 'failed'; kind: ModelKind }
  /** `first` means that it still has to be downloaded. */
  | { status: 'loading'; kind: ModelKind; percent: number; first: boolean };

type Call =
  | Omit<Extract<ToWorker, { type: 'load' }>, 'id'>
  | Omit<Extract<ToWorker, { type: 'write' }>, 'id'>
  | Omit<Extract<ToWorker, { type: 'embed' }>, 'id'>;
type Done = Extract<FromWorker, { type: 'done' }>;

/** Remembers which model is on this device and works. A new version of it has to be asked for again. */
const version: Record<ModelKind, string> = { writes: WRITER.revision, finds: 'finds' };
const saved = {
  has: (kind: ModelKind) => localStorage.getItem('ananas.chat.model') === version[kind],
  set: (kind: ModelKind) => localStorage.setItem('ananas.chat.model', version[kind]),
  clear: () => localStorage.removeItem('ananas.chat.model'),
};
/**
 * A browser that runs out of memory closes the page and opens it again without a word. While the
 * model works there is a note in the tab. If it is still there on the next visit, that happened.
 */
const working = {
  start: () => sessionStorage.setItem('ananas.chat.working', 'yes'),
  stop: () => sessionStorage.removeItem('ananas.chat.working'),
  wasCutOff: () => sessionStorage.getItem('ananas.chat.working') !== null,
};

export interface LocalModel {
  /** Only where the device is strong enough for it. */
  writer?: Writer;
  embedder: Embedder;
  load: () => Promise<void>;
  stop: () => void;
}

function startWorker(kind: ModelKind, onProgress: (percent: number) => void, onBreak: () => void): LocalModel {
  // A page may only start workers from its own address, and chat.ananas.earth gets its code from
  // ananas.earth. A worker that does nothing but import the real one is allowed.
  const source = `import ${JSON.stringify(new URL(workerUrl, location.href).href)};`;
  const starter = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(starter, { type: 'module' });
  const waiting = new Map<number, { resolve: (done: Done) => void; reject: (error: Error) => void; onText?: (text: string) => void }>();
  let nextId = 0;
  const send = (message: ToWorker) => worker.postMessage(message);

  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'progress') return onProgress(Math.round(data.share * 100));
    const call = waiting.get(data.id);
    if (data.type === 'text') return call?.onText?.(data.text);
    waiting.delete(data.id);
    if (waiting.size === 0) working.stop();
    if (data.type === 'error') call?.reject(new Error(data.message));
    else call?.resolve(data);
  };
  worker.onerror = (event) => {
    const error = new Error(event.message || 'The model stopped');
    for (const call of waiting.values()) call.reject(error);
    waiting.clear();
    working.stop();
    onBreak();
  };

  const run = (message: Call, options: { signal?: AbortSignal; onText?: (text: string) => void } = {}) =>
    new Promise<Done>((resolve, reject) => {
      const { signal, onText } = options;
      if (signal?.aborted) return reject(signal.reason);
      const id = nextId++;
      waiting.set(id, { resolve, reject, onText });
      working.start();
      signal?.addEventListener(
        'abort',
        () => {
          if (!waiting.delete(id)) return;
          if (waiting.size === 0) working.stop();
          send({ id, type: 'stop' });
          reject(signal.reason);
        },
        { once: true },
      );
      send({ ...message, id });
    });

  return {
    load: async () => {
      await run({ type: 'load', kind });
    },
    writer:
      kind === 'writes'
        ? {
            id: 'device',
            write: async (messages, { maxTokens = 500, signal, onText } = {}) =>
              (await run({ type: 'write', messages, maxTokens }, { signal, onText })).text ?? '',
          }
        : undefined,
    embedder: { id: 'device', embed: async (texts) => (await run({ type: 'embed', texts })).vectors ?? [] },
    stop: () => {
      worker.terminate();
      working.stop();
      URL.revokeObjectURL(starter);
    },
  };
}

/** The model on this device. It is only downloaded when somebody asks for it. After that it starts by itself. */
export function useModel() {
  const [state, setState] = useState<ModelState>({ status: 'checking' });
  const running = useRef<LocalModel>(undefined);

  const turnOn = useCallback(async (kind: ModelKind) => {
    running.current?.stop();
    const fail = () => {
      if (running.current !== model) return;
      model.stop();
      running.current = undefined;
      setState({ status: 'failed', kind });
    };
    const model = startWorker(kind, (percent) => setState((now) => (now.status === 'loading' ? { ...now, percent } : now)), fail);
    running.current = model;
    setState({ status: 'loading', kind, percent: 0, first: !saved.has(kind) });
    // Without this a browser may delete the download when the disk gets full.
    void navigator.storage?.persist?.();
    try {
      await model.load();
      if (running.current !== model) return;
      saved.set(kind);
      setState({ status: 'on', kind });
    } catch (error) {
      console.error(error);
      fail();
    }
  }, []);

  useEffect(() => {
    let gone = false;
    const wasCutOff = working.wasCutOff();
    working.stop();
    if (wasCutOff) saved.clear();
    // Somebody who leaves or reloads the page has not seen a crash.
    addEventListener('pagehide', working.stop);
    void whatRunsHere().then((kind) => {
      if (gone) return;
      if (wasCutOff) setState({ status: 'failed', kind });
      else if (saved.has(kind)) void turnOn(kind);
      else setState({ status: 'off', kind });
    });
    return () => {
      gone = true;
      removeEventListener('pagehide', working.stop);
      running.current?.stop();
      running.current = undefined;
    };
  }, [turnOn]);

  return { state, turnOn, model: state.status === 'on' ? running.current : undefined };
}
