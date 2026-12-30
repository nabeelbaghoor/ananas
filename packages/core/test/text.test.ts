import { describe, expect, it } from 'vitest';
import { canonicalUrl, fold, plainText, safeUrl, shorten } from '../src/text.ts';

describe('plainText', () => {
  it('removes tags and scripts, and decodes entities', () => {
    expect(plainText('<b>Tea</b> &amp; coffee<script>alert(1)</script> &#39;now&#x27;')).toBe("Tea & coffee 'now'");
  });
  it('survives nonsense entities', () => {
    expect(plainText('&#99999999999; &unknown;')).toBe('&#99999999999; &unknown;');
  });
});

describe('safeUrl', () => {
  it('only lets web links through', () => {
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('data:text/html,hi')).toBeUndefined();
    expect(safeUrl('not a link')).toBeUndefined();
    expect(safeUrl('https://example.com/a')).toBe('https://example.com/a');
  });
  it('drops tracking parameters and keeps the rest', () => {
    expect(safeUrl('https://example.com/a?id=7&utm_source=x&at_medium=RSS')).toBe('https://example.com/a?id=7');
  });
});

describe('canonicalUrl', () => {
  it('treats spellings of the same page as one', () => {
    expect(canonicalUrl('https://www.example.com/a/')).toBe(canonicalUrl('http://m.example.com/a#top'));
  });
});

describe('shorten and fold', () => {
  it('never cuts a character in half', () => {
    expect(shorten('😀'.repeat(10), 4)).toBe('😀😀😀😀…');
  });
  it('ignores accents, case and punctuation', () => {
    expect(fold('Ananás!')).toBe(fold('ANANAS'));
  });
});
