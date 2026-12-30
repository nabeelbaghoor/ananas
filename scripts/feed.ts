import { XMLParser } from 'fast-xml-parser';

export interface FeedItem {
  title: string;
  link: string;
  summary?: string;
  /** Minutes since 1970. */
  date?: number;
}

/** Newspapers still publish in EUC-KR, GB2312, Shift_JIS and friends. */
export function decodeFeed(bytes: Uint8Array, contentType: string): string {
  const start = new TextDecoder('latin1').decode(bytes.subarray(0, 300));
  const charset = /encoding=["']([\w-]+)["']/i.exec(start)?.[1] ?? /charset=([\w-]+)/i.exec(contentType)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  // Feeds from strangers: never expand entities a document defines for itself.
  processEntities: false,
  htmlEntities: false,
  parseTagValue: false,
  isArray: (name) => name === 'item' || name === 'entry' || name === 'link',
});

type Node = string | { [key: string]: Node | Node[] | undefined };

/** Understands RSS 2.0, RSS 1.0 (RDF) and Atom. */
export function parseFeed(xml: string): FeedItem[] {
  const root = parser.parse(xml.replace(/^\uFEFF/, '').trimStart()) as Record<string, Record<string, unknown> | undefined>;
  const rss = root.rss?.channel as Record<string, unknown> | undefined;
  const items = (rss?.item ?? root['rdf:RDF']?.item ?? root.feed?.entry ?? []) as Record<string, Node | Node[]>[];
  return items.map((item) => ({
    title: text(item.title),
    link: linkOf(item),
    summary: text(item.description) || text(item.summary) || undefined,
    date: dateOf(text(item.pubDate) || text(item['dc:date']) || text(item.published) || text(item.updated)),
  }));
}

function text(node: Node | Node[] | undefined): string {
  if (node === undefined || node === null) return '';
  if (Array.isArray(node)) return text(node[0]);
  return unescapeXml(typeof node === 'object' ? text(node['#text']) : String(node)).trim();
}

function linkOf(item: Record<string, Node | Node[]>): string {
  const links = (Array.isArray(item.link) ? item.link : [item.link]).filter((link) => link !== undefined);
  const atom = links.find(
    (link) => typeof link === 'object' && !Array.isArray(link) && (link['@rel'] ?? 'alternate') === 'alternate' && link['@href'],
  );
  if (atom && typeof atom === 'object' && !Array.isArray(atom)) return text(atom['@href']);
  return text(links[0]) || text(item.guid) || text(item['@rdf:about']);
}

const unescapeXml = (value: string) =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

function dateOf(value: string): number | undefined {
  // "2026-12-30 14:05:00" has no time zone. Being a few hours off does not matter here.
  const time = Date.parse(value.replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d(:\d\d)?)$/, '$1T$2Z'));
  return Number.isNaN(time) ? undefined : Math.floor(time / 60_000);
}
