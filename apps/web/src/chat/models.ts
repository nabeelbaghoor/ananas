import { needsPlainEngine } from '@ananas/core';

/**
 * Qwen 3.5 (Apache 2.0) with 2 billion parameters. It was made for about 200 languages, and it is the
 * smallest one we tried that can. The next smaller version translated "dream" into Arabic as "eat".
 */
export const WRITER = {
  id: 'onnx-community/Qwen3.5-2B-ONNX-OPT',
  /** The exact version. The files behind it can never change. */
  revision: 'ed446636739bf426e73c5a00714fd8e010d36c21',
  megabytes: 1400,
  /** The parts of the model we need. There is one more, for pictures. */
  parts: ['embed_tokens', 'decoder_model_merged'],
};

/** The model that finds the right paragraphs. See packages/core/src/rank/embed.ts. */
export const EMBEDDER_MEGABYTES = 130;

/** What a device can do: write an answer, or only find the passages that have it. */
export type ModelKind = 'writes' | 'finds';
export const DOWNLOAD_MEGABYTES: Record<ModelKind, number> = { writes: WRITER.megabytes + EMBEDDER_MEGABYTES, finds: EMBEDDER_MEGABYTES };

/** A phone closes a page that needs as much memory as the writer, and some computers have no graphics chip the browser can use. */
export async function whatRunsHere(): Promise<ModelKind> {
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad says it is a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod|Android|Mobile/.test(userAgent) || (needsPlainEngine(userAgent) && maxTouchPoints > 1)) return 'finds';
  const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  return (await gpu?.requestAdapter().catch(() => null)) ? 'writes' : 'finds';
}
