/// <reference lib="webworker" />
import type { ChatMessage, Embedder } from '@ananas/core';
import {
  env,
  InterruptableStoppingCriteria,
  type ProgressInfo,
  pipeline,
  type TextGenerationPipeline,
  TextStreamer,
} from '@huggingface/transformers';
import { startEmbedder } from '../embedder.ts';
import { DOWNLOAD_MEGABYTES, EMBEDDER_MEGABYTES, type ModelKind, WRITER } from './models.ts';

/** Both models run here, away from the page, so typing and scrolling stay smooth. */
export type ToWorker =
  | { id: number; type: 'load'; kind: ModelKind }
  | { id: number; type: 'write'; messages: ChatMessage[]; maxTokens: number }
  | { id: number; type: 'embed'; texts: string[] }
  | { id: number; type: 'stop' };
export type FromWorker =
  | { type: 'progress'; share: number }
  | { type: 'text'; id: number; text: string }
  | { type: 'done'; id: number; text?: string; vectors?: Float32Array[] }
  | { type: 'error'; id: number; message: string };

const post = (message: FromWorker) => self.postMessage(message);
env.allowLocalModels = false;

let writer: TextGenerationPipeline;
let embedder: Embedder;
const stopper = new InterruptableStoppingCriteria();
/** The piece of work that runs now, and those that were stopped before they began. */
let current = -1;
const stopped = new Set<number>();

async function load(kind: ModelKind) {
  if (kind === 'finds') {
    embedder = await startEmbedder((share) => post({ type: 'progress', share }));
    return;
  }
  const adapter = await (
    navigator as unknown as { gpu: { requestAdapter(): Promise<{ features: Set<string> } | null> } }
  ).gpu.requestAdapter();
  const precision = adapter?.features.has('shader-f16') ? 'q4f16' : 'q4';
  const share = { writer: 0, embedder: 0 };
  const report = () =>
    post({
      type: 'progress',
      share: (share.writer * WRITER.megabytes + share.embedder * EMBEDDER_MEGABYTES) / DOWNLOAD_MEGABYTES.writes,
    });
  // One after the other: two downloads at once are not faster, and starting two models at once needs more memory.
  embedder = await startEmbedder((done) => {
    share.embedder = done;
    report();
  });
  share.embedder = 1;
  writer = await pipeline('text-generation', WRITER.id, {
    revision: WRITER.revision,
    device: 'webgpu',
    dtype: Object.fromEntries(WRITER.parts.map((part) => [part, precision])),
    progress_callback: (event: ProgressInfo) => {
      if (event.status !== 'progress_total') return;
      share.writer = event.progress / 100;
      report();
    },
  });
  // The same goes for this one: it is better to find out now that it cannot run.
  await write(-1, [{ role: 'user', content: 'Hi' }], 1);
}

async function write(id: number, messages: ChatMessage[], maxTokens: number): Promise<string> {
  let text = '';
  let shown = 0;
  const streamer = new TextStreamer(writer.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (piece: string) => {
      text += piece;
      const now = performance.now();
      if (now - shown < 60) return;
      shown = now;
      post({ type: 'text', id, text });
    },
  });
  const prompt = writer.tokenizer.apply_chat_template(messages, {
    tokenize: false,
    add_generation_prompt: true,
    // Thinking first would make a small model a little smarter and everybody else wait a minute.
    enable_thinking: false,
  } as Parameters<typeof writer.tokenizer.apply_chat_template>[1]) as string;
  stopper.reset();
  await writer(prompt, {
    max_new_tokens: maxTokens,
    do_sample: false,
    return_full_text: false,
    add_special_tokens: false,
    streamer,
    stopping_criteria: stopper,
  });
  return text;
}

async function work(message: Exclude<ToWorker, { type: 'stop' }>) {
  const { id } = message;
  if (stopped.delete(id)) return post({ type: 'done', id, text: '' });
  current = id;
  try {
    if (message.type === 'load') {
      await load(message.kind);
      post({ type: 'done', id });
    } else if (message.type === 'embed') post({ type: 'done', id, vectors: await embedder.embed(message.texts) });
    else post({ type: 'done', id, text: await write(id, message.messages, message.maxTokens) });
  } catch (error) {
    post({ type: 'error', id, message: error instanceof Error ? error.message : String(error) });
  }
  current = -1;
}

// The graphics chip can only do one thing at a time, so everything waits for its turn.
let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'stop') {
    if (data.id === current) stopper.interrupt();
    else if (data.id > current) stopped.add(data.id);
  } else queue = queue.then(() => work(data));
};
