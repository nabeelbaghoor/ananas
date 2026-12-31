/// <reference lib="webworker" />
import type { Embedder } from '@ananas/core';
import { startEmbedder } from './embedder.ts';

/** The model runs here, away from the page, so typing and scrolling stay smooth. */
export type ToWorker = { id: number; type: 'load' } | { id: number; type: 'embed'; texts: string[] };
export type FromWorker =
  | { type: 'progress'; share: number }
  | { type: 'ready'; id: number }
  | { type: 'vectors'; id: number; vectors: Float32Array[] }
  | { type: 'error'; id: number; message: string };

const post = (message: FromWorker) => self.postMessage(message);
let embedder: Promise<Embedder> | undefined;

function load() {
  embedder ??= startEmbedder((share) => post({ type: 'progress', share }));
  return embedder;
}

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    const model = await load();
    if (data.type === 'load') post({ type: 'ready', id: data.id });
    else post({ type: 'vectors', id: data.id, vectors: await model.embed(data.texts) });
  } catch (error) {
    embedder = undefined;
    post({ type: 'error', id: data.id, message: error instanceof Error ? error.message : String(error) });
  }
};
