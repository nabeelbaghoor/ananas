import type { Source } from '../types.ts';
import { appStore } from './apps.ts';
import { github } from './github.ts';
import { hackerNews } from './hackernews.ts';
import { lemmy } from './lemmy.ts';
import { mwmbl } from './mwmbl.ts';
import { news } from './news.ts';
import { openLibrary } from './openlibrary.ts';
import { doaj, europePmc } from './papers.ts';
import { qiita } from './qiita.ts';
import { searxng } from './searxng.ts';
import { stackOverflow } from './stackoverflow.ts';
import { wikipedia } from './wikipedia.ts';

/** Every source Ananas knows. To add one, write a file next to this one and list it here. */
export const SOURCES: readonly Source[] = [
  mwmbl,
  searxng,
  wikipedia,
  news,
  appStore,
  doaj,
  europePmc,
  github,
  stackOverflow,
  qiita,
  lemmy,
  hackerNews,
  openLibrary,
];
