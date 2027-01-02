/**
 * Reads the feed of every outlet in data/news.json and writes one small file the web app can
 * search, and a tiny one next to it (now.json) for the start page. GitHub Actions runs this a few
 * times a day (.github/workflows/site.yml).
 *
 *   npm run news                            # writes apps/web/public/news.json
 *   npm run news -- --only ko,ja            # just some languages, handy when adding an outlet
 *   npm run news -- --previous <url>        # keep recent headlines from an earlier build
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fold, type Headline, type NewsIndex, newestPerLanguage, plainText, safeUrl, shorten } from '@ananas/core';
import { decodeFeed, parseFeed } from './feed.ts';

interface Outlet {
  name: string;
  language: string;
  country: string;
  homepage: string;
  feed: string;
}

const MAX_AGE_DAYS = 4;
const MAX_PER_OUTLET = 60;
const AT_ONCE = 10;

const { values } = parseArgs({
  options: {
    only: { type: 'string' },
    previous: { type: 'string' },
    out: { type: 'string', default: 'apps/web/public/news.json' },
  },
});

const all: Outlet[] = JSON.parse(await fs.readFile('data/news.json', 'utf8'));
const wanted = values.only?.split(',');
const outlets = wanted ? all.filter((outlet) => wanted.includes(outlet.language)) : all;
const now = Math.floor(Date.now() / 60_000);
const oldest = now - MAX_AGE_DAYS * 1440;

const previous = await loadPrevious(values.previous);
const headlines = new Map<string, Headline>();
const report: string[] = [];

const queue = outlets.map((outlet, index) => ({ outlet, index }));
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await read(job.outlet, job.index);
  }),
);

async function read(outlet: Outlet, index: number): Promise<void> {
  const old = previous.get(outlet.name) ?? [];
  let fresh: Headline[] = [];
  let problem = '';
  try {
    fresh = await download(outlet, index, new Map(old.map((item) => [item.u, item.d])));
    if (fresh.length === 0) problem = 'nothing recent in the feed';
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }
  const titles = new Set<string>();
  let kept = 0;
  for (const item of [...fresh, ...old.map((entry) => ({ ...entry, o: index }))].sort((a, b) => b.d - a.d)) {
    const title = fold(item.t);
    if (kept >= MAX_PER_OUTLET || item.d < oldest || headlines.has(item.u) || titles.has(title)) continue;
    titles.add(title);
    headlines.set(item.u, item);
    kept++;
  }
  if (kept === 0 && !problem) problem = 'nothing newer than 4 days';
  report.push(`${problem ? 'x' : ' '} ${outlet.language}  ${String(kept).padStart(3)}  ${outlet.name}${problem ? `: ${problem}` : ''}`);
}

async function download(outlet: Outlet, index: number, knownDates: Map<string, number>): Promise<Headline[]> {
  const response = await fetch(outlet.feed, {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; ananas-news-index)',
      accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
    },
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const xml = decodeFeed(new Uint8Array(await response.arrayBuffer()), response.headers.get('content-type') ?? '');
  return parseFeed(xml).flatMap((item): Headline[] => {
    const url = safeUrl(item.link);
    const title = shorten(plainText(item.title), 180);
    if (!url || title.length < 4) return [];
    const summary = shorten(plainText(item.summary), 180);
    // Some feeds have no dates. Those headlines get the time we first saw them.
    const date = Math.min(item.date ?? knownDates.get(url) ?? now, now);
    return [{ t: title, u: url, ...(summary && summary !== title ? { s: summary } : {}), l: outlet.language, o: index, d: date }];
  });
}

async function loadPrevious(from: string | undefined): Promise<Map<string, Headline[]>> {
  const byOutlet = new Map<string, Headline[]>();
  if (!from) return byOutlet;
  try {
    const response = await fetch(from, { signal: AbortSignal.timeout(25_000) });
    if (!response.ok) return byOutlet;
    const index = (await response.json()) as NewsIndex;
    for (const item of index.headlines) {
      const name = index.outlets[item.o]?.name;
      if (name) byOutlet.set(name, [...(byOutlet.get(name) ?? []), item]);
    }
  } catch {
    // The first build has nothing to continue from.
  }
  return byOutlet;
}

const index: NewsIndex = {
  built: new Date().toISOString(),
  outlets: outlets.map(({ name, country, homepage }) => ({ name, country, homepage })),
  headlines: [...headlines.values()].sort((a, b) => b.d - a.d),
};
await fs.writeFile(values.out, JSON.stringify(index));
await fs.writeFile(path.join(path.dirname(values.out), 'now.json'), JSON.stringify(newestPerLanguage(index)));

const working = report.filter((line) => !line.startsWith('x')).length;
console.log(report.sort().join('\n'));
console.log(
  `\n${index.headlines.length} headlines from ${working} of ${outlets.length} outlets, ${Math.round((await fs.stat(values.out)).size / 1024)} KB`,
);
if (index.headlines.length === 0) process.exit(1);
