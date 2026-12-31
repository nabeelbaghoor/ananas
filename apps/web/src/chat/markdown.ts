export type Block = { type: 'text' | 'heading' | 'code'; lines: string[] } | { type: 'list'; ordered: boolean; lines: string[] };

/** Splits the Markdown that models write into paragraphs, headings, lists and code. */
export function readBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | undefined;
  const start = (block: Block) => {
    blocks.push(block);
    return block;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('```')) {
      open = open?.type === 'code' ? undefined : start({ type: 'code', lines: [] });
      continue;
    }
    if (open?.type === 'code') {
      open.lines.push(raw);
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const item = /^(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line);
    if (!line || /^([-*_])\1{2,}$/.test(line)) open = undefined;
    else if (heading) {
      start({ type: 'heading', lines: [heading[1] as string] });
      open = undefined;
    } else if (item) {
      const ordered = item[1] !== undefined;
      // Lists often come with empty lines between the items. They are still one list.
      const last = blocks.at(-1);
      if (last?.type === 'list' && last.ordered === ordered) last.lines.push(item[2] as string);
      else start({ type: 'list', ordered, lines: [item[2] as string] });
      open = undefined;
    } else if (open) open.lines.push(line);
    else open = start({ type: 'text', lines: [line] });
  }
  return blocks;
}
