import type { Embedder, Result, Translation } from '../types.ts';

/**
 * Bekko Embedding (MIT) turns a sentence in any of 100+ languages into 384 numbers, so that
 * sentences with the same meaning end up close together. The download is about 130 MB, once.
 * eval/README.md compares it with the alternatives.
 */
export const DEFAULT_MODEL = 'hotchpotch/bekko-embedding-v1-a8m';

export interface EmbedderOptions {
  model?: string;
  /** Which version of the model file to use. The default model only needs the default. */
  dtype?: 'fp32' | 'fp16' | 'q8' | 'q4';
  device?: 'wasm' | 'webgpu' | 'cpu';
  /** Run the model on the engine without WebGPU. It is half the size. See needsPlainEngine. */
  plainEngine?: boolean;
  /** 0 to 1 while the model downloads. */
  onProgress?: (share: number) => void;
}

/**
 * Safari, and every browser on an iPhone, needs a third less memory with the plain engine and ranks
 * just as fast. With the WebGPU one the page grows to 1.5 GB, and a phone closes it.
 * https://bugs.webkit.org/show_bug.cgi?id=304810
 *
 * Chrome says "AppleWebKit" too, but on an iPhone it calls itself CriOS.
 */
export const needsPlainEngine = (userAgent: string) => /AppleWebKit\//.test(userAgent) && !/Chrome\//.test(userAgent);

/** The library is only loaded when somebody asks for ranking by meaning. */
export async function createEmbedder(options: EmbedderOptions = {}): Promise<Embedder> {
  const { env, pipeline } = await import('@huggingface/transformers');
  // The library picks the plain engine for some versions of Safari itself, but it cannot recognise Safari inside a worker.
  const engine = env.backends.onnx.wasm?.wasmPaths as { mjs: string; wasm: string } | undefined;
  if (options.plainEngine && engine) {
    engine.mjs = engine.mjs.replace('.asyncify', '');
    engine.wasm = engine.wasm.replace('.asyncify', '');
  }
  const id = options.model ?? DEFAULT_MODEL;
  const extract = await pipeline('feature-extraction', id, {
    dtype: options.dtype ?? 'fp32', // For this model "fp32" is the compact file: the vocabulary inside it is already int8.
    device: options.device,
    progress_callback: (event: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (event.status === 'progress' && event.file?.endsWith('.onnx') && event.total)
        options.onProgress?.((event.loaded ?? 0) / event.total);
    },
  });
  return {
    id,
    async embed(texts) {
      const vectors: Float32Array[] = [];
      for (let start = 0; start < texts.length; start += 16) {
        const output = await extract(texts.slice(start, start + 16), { pooling: 'mean', normalize: true });
        for (const row of output.tolist() as number[][]) vectors.push(Float32Array.from(row));
      }
      return vectors;
    },
  };
}

/** Cosine similarity. The vectors are already normalised. */
export function similarity(a: Float32Array, b: Float32Array): number {
  const length = Math.min(a.length, b.length);
  let total = 0;
  for (let i = 0; i < length; i++) total += (a[i] as number) * (b[i] as number);
  return total;
}

export const textToEmbed = (result: Pick<Result, 'title' | 'snippet'>) => `${result.title}. ${result.snippet ?? ''}`.slice(0, 400);

/**
 * Works out how close each result is to the query in meaning.
 *
 * Models score text in the query's own language a little higher, whatever it says. So every
 * result is compared twice: with the query as it was typed, and with the query translated into
 * the language of the result. The average is fair to both, and one bad translation cannot sink
 * a result on its own.
 */
export class MeaningIndex {
  /** Vectors by text, because the same result is ranked again every time a new list arrives. */
  #vectors = new Map<string, Promise<Float32Array>>();
  #embedder: Embedder;

  constructor(embedder: Embedder) {
    this.#embedder = embedder;
  }

  async similarities(query: string, translations: Translation[], results: Pick<Result, 'title' | 'snippet' | 'lang'>[]): Promise<number[]> {
    const byLang = new Map(translations.map((translation) => [translation.lang, translation]));
    const texts = [query, ...translations.map((translation) => translation.text), ...results.map(textToEmbed)];
    const vectors = new Map((await this.#lookup(texts)).map((vector, i) => [texts[i] as string, vector]));
    const original = vectors.get(query) as Float32Array;
    return results.map((result) => {
      const vector = vectors.get(textToEmbed(result)) as Float32Array;
      const asTyped = similarity(original, vector);
      const translation = byLang.get(result.lang);
      if (!translation || translation.text === query) return asTyped;
      const weight = translation.confidence / 2;
      return asTyped * (1 - weight) + similarity(vectors.get(translation.text) as Float32Array, vector) * weight;
    });
  }

  #lookup(texts: string[]): Promise<Float32Array[]> {
    const missing = [...new Set(texts)].filter((text) => !this.#vectors.has(text));
    if (missing.length > 0) {
      const batch = this.#embedder.embed(missing);
      missing.forEach((text, i) => {
        const vector = batch.then((vectors) => vectors[i] as Float32Array);
        vector.catch(() => this.#vectors.delete(text));
        this.#vectors.set(text, vector);
      });
    }
    return Promise.all(texts.map((text) => this.#vectors.get(text) as Promise<Float32Array>));
  }
}
