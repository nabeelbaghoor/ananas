import { describe, expect, it } from 'vitest';
import { readBlocks } from '../src/chat/markdown.ts';

describe('Markdown from a model', () => {
  it('becomes paragraphs, headings, lists and code', () => {
    const text = 'Two lines\nof text.\n\n## Why\n1. One\n\n2. Two\n- Dot\n\n```js\nlet a = 1;\n\n  a++;\n```\nEnd.';
    expect(readBlocks(text)).toEqual([
      { type: 'text', lines: ['Two lines', 'of text.'] },
      { type: 'heading', lines: ['Why'] },
      { type: 'list', ordered: true, lines: ['One', 'Two'] },
      { type: 'list', ordered: false, lines: ['Dot'] },
      { type: 'code', lines: ['let a = 1;', '', '  a++;'] },
      { type: 'text', lines: ['End.'] },
    ]);
  });

  it('can be read while it is still being written', () => {
    expect(readBlocks('```\nhalf')).toEqual([{ type: 'code', lines: ['half'] }]);
    expect(readBlocks('')).toEqual([]);
  });
});
