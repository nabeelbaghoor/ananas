import { describe, expect, it } from 'vitest';
import { decodeFeed, parseFeed } from '../feed.ts';

describe('parseFeed', () => {
  it('reads RSS 2.0', () => {
    const [item] = parseFeed(`<?xml version="1.0"?><rss><channel><item><title><![CDATA[지진 소식]]></title>
      <link>https://example.com/1</link><pubDate>Wed, 30 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`);
    expect(item).toMatchObject({ title: '지진 소식', link: 'https://example.com/1', date: Date.UTC(2026, 11, 30, 10) / 60_000 });
  });

  it('reads Atom', () => {
    const [item] = parseFeed(`<feed><entry><title>Hej</title><link rel="alternate" href="https://example.com/2"/>
      <updated>2026-12-30T10:00:00Z</updated></entry></feed>`);
    expect(item).toMatchObject({ title: 'Hej', link: 'https://example.com/2' });
  });

  it('reads RSS 1.0', () => {
    const [item] = parseFeed('<rdf:RDF><item><title>ニュース</title><link>https://example.com/3</link></item></rdf:RDF>');
    expect(item).toMatchObject({ title: 'ニュース', link: 'https://example.com/3' });
  });

  it('returns nothing for a page that is not a feed', () => {
    expect(parseFeed('<html><body>Moved</body></html>')).toEqual([]);
  });
});

describe('decodeFeed', () => {
  it('reads old Korean and Russian encodings', () => {
    const start = new TextEncoder().encode('<?xml version="1.0" encoding="euc-kr"?>');
    expect(decodeFeed(new Uint8Array([...start, 0xc7, 0xd1, 0xb1, 0xdb]), '')).toContain('한글');
    expect(decodeFeed(new Uint8Array([0xcc, 0xe8, 0xf0]), 'text/xml; charset=windows-1251')).toBe('Мир');
  });
});
