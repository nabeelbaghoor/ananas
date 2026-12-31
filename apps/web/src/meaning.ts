import { type Embedder, MeaningIndex } from '@ananas/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FromWorker, ToWorker } from './meaning.worker.ts';

export type MeaningState = { status: 'off' | 'on' | 'failed' } | { status: 'loading'; percent: number };

/**
 * A phone closes a page that takes too much memory, and then loads it again. Nobody tells us, so
 * while the model works there is a note in the tab. If it is still there when the page starts, the
 * model was the reason, and starting it again would only bring the page down again.
 */
const working = {
  start: () => sessionStorage.setItem('ananas.meaning.working', 'yes'),
  stop: () => sessionStorage.removeItem('ananas.meaning.working'),
  wasCutOff: () => sessionStorage.getItem('ananas.meaning.working') !== null,
};

function startWorker(onProgress: (percent: number) => void, onBreak: () => void) {
  const worker = new Worker(new URL('./meaning.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (vectors: Float32Array[]) => void; reject: (error: Error) => void }>();
  let nextId = 0;
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'progress') return onProgress(Math.round(data.share * 100));
    const call = waiting.get(data.id);
    waiting.delete(data.id);
    if (waiting.size === 0) working.stop();
    if (data.type === 'error') call?.reject(new Error(data.message));
    else call?.resolve(data.type === 'vectors' ? data.vectors : []);
  };
  const giveUp = () => {
    for (const call of waiting.values()) call.reject(new Error('The ranking worker stopped'));
    waiting.clear();
    working.stop();
  };
  worker.onerror = giveUp;
  const ask = (message: Omit<Extract<ToWorker, { type: 'load' }>, 'id'> | Omit<Extract<ToWorker, { type: 'embed' }>, 'id'>) =>
    new Promise<Float32Array[]>((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      working.start();
      worker.postMessage({ ...message, id });
    });
  const embedder: Embedder = {
    id: 'worker',
    embed: (texts) =>
      ask({ type: 'embed', texts }).catch((error) => {
        onBreak();
        throw error;
      }),
  };
  // Somebody who leaves or reloads the page has not seen a crash.
  addEventListener('pagehide', working.stop);
  const stop = () => {
    removeEventListener('pagehide', working.stop);
    worker.terminate();
    giveUp();
  };
  return { load: () => ask({ type: 'load' }), index: new MeaningIndex(embedder), stop };
}

/** Ranking by meaning is off until somebody asks for it. After that it is remembered. */
export function useMeaning() {
  const [state, setState] = useState<MeaningState>({ status: 'off' });
  const running = useRef<ReturnType<typeof startWorker>>(undefined);

  const turnOn = useCallback(async () => {
    if (running.current) return;
    const fail = () => {
      if (running.current !== worker) return;
      worker.stop();
      running.current = undefined;
      setState({ status: 'failed' });
    };
    const worker = startWorker((percent) => setState((now) => (now.status === 'loading' ? { status: 'loading', percent } : now)), fail);
    running.current = worker;
    setState({ status: 'loading', percent: 0 });
    try {
      await worker.load();
      localStorage.setItem('ananas.meaning', 'on');
      setState({ status: 'on' });
    } catch {
      fail();
    }
  }, []);

  const turnOff = useCallback(() => {
    localStorage.removeItem('ananas.meaning');
    running.current?.stop();
    running.current = undefined;
    setState({ status: 'off' });
  }, []);

  useEffect(() => {
    if (working.wasCutOff()) {
      working.stop();
      localStorage.removeItem('ananas.meaning');
      setState({ status: 'failed' });
    } else if (localStorage.getItem('ananas.meaning') === 'on') void turnOn();
    return () => {
      running.current?.stop();
      running.current = undefined;
    };
  }, [turnOn]);

  return { state, turnOn, turnOff, index: state.status === 'on' ? running.current?.index : undefined };
}
