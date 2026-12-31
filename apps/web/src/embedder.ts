import { createEmbedder, type Embedder, needsPlainEngine } from '@ananas/core';

/** Starts the model that compares meanings, on whatever this device can run it on. For use inside a worker. */
export async function startEmbedder(onProgress: (share: number) => void): Promise<Embedder> {
  if (needsPlainEngine(navigator.userAgent)) return start('wasm', onProgress, true);
  return 'gpu' in navigator ? start('webgpu', onProgress).catch(() => start('wasm', onProgress)) : start('wasm', onProgress);
}

async function start(device: 'webgpu' | 'wasm', onProgress: (share: number) => void, plainEngine = false) {
  const model = await createEmbedder({ device, plainEngine, onProgress });
  // Some graphics chips load the model and then cannot run it. Better to find out now.
  await model.embed(['ananas']);
  return model;
}
