/// <reference lib="webworker" />
import { createEmbedder, needsPlainEngine } from '@ananas/core';

/** The model runs here, away from the page, so typing and scrolling stay smooth. */
export type ToWorker = { id: number; type: 'load' } | { id: number; type: 'embed'; texts: string[] };
export type FromWorker =
  | { type: 'progress'; share: number }
  | { type: 'ready'; id: number }
  | { type: 'vectors'; id: number; vectors: Float32Array[] }
  | { type: 'error'; id: number; message: string };

const post = (message: FromWorker) => self.postMessage(message);
let embedder: ReturnType<typeof createEmbedder> | undefined;

async function start(device: 'webgpu' | 'wasm', plainEngine = false) {
  const model = await createEmbedder({ device, plainEngine, onProgress: (share) => post({ type: 'progress', share }) });
  // Some graphics chips load the model and then cannot run it. Better to find out now.
  await model.embed(['ananas']);
  return model;
}

function load() {
  if (needsPlainEngine(navigator.userAgent)) embedder ??= start('wasm', true);
  else embedder ??= 'gpu' in navigator ? start('webgpu').catch(() => start('wasm')) : start('wasm');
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
