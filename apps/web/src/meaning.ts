import { type Embedder, MeaningIndex } from '@ananas/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FromWorker, ToWorker } from './meaning.worker.ts';

export type MeaningState = { status: 'off' | 'on' | 'failed' } | { status: 'loading'; percent: number };

function startWorker(onProgress: (percent: number) => void) {
  const worker = new Worker(new URL('./meaning.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (vectors: Float32Array[]) => void; reject: (error: Error) => void }>();
  let nextId = 0;
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'progress') return onProgress(Math.round(data.share * 100));
    const call = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.type === 'error') call?.reject(new Error(data.message));
    else call?.resolve(data.type === 'vectors' ? data.vectors : []);
  };
  worker.onerror = () => {
    for (const call of waiting.values()) call.reject(new Error('The ranking worker stopped'));
    waiting.clear();
  };
  const ask = (message: Omit<Extract<ToWorker, { type: 'load' }>, 'id'> | Omit<Extract<ToWorker, { type: 'embed' }>, 'id'>) =>
    new Promise<Float32Array[]>((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ ...message, id });
    });
  const embedder: Embedder = { id: 'worker', embed: (texts) => ask({ type: 'embed', texts }) };
  return { load: () => ask({ type: 'load' }), index: new MeaningIndex(embedder), stop: () => worker.terminate() };
}

/** Ranking by meaning is off until somebody asks for it. After that it is remembered. */
export function useMeaning() {
  const [state, setState] = useState<MeaningState>({ status: 'off' });
  const running = useRef<ReturnType<typeof startWorker>>(undefined);

  const turnOn = useCallback(async () => {
    if (running.current) return;
    const worker = startWorker((percent) => setState((now) => (now.status === 'loading' ? { status: 'loading', percent } : now)));
    running.current = worker;
    setState({ status: 'loading', percent: 0 });
    try {
      await worker.load();
      localStorage.setItem('ananas.meaning', 'on');
      setState({ status: 'on' });
    } catch {
      worker.stop();
      running.current = undefined;
      setState({ status: 'failed' });
    }
  }, []);

  const turnOff = useCallback(() => {
    localStorage.removeItem('ananas.meaning');
    running.current?.stop();
    running.current = undefined;
    setState({ status: 'off' });
  }, []);

  useEffect(() => {
    if (localStorage.getItem('ananas.meaning') === 'on') void turnOn();
    return () => {
      running.current?.stop();
      running.current = undefined;
    };
  }, [turnOn]);

  return { state, turnOn, turnOff, index: state.status === 'on' ? running.current?.index : undefined };
}
