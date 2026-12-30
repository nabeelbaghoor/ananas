import { fileURLToPath } from 'node:url';
import { SITE_URL } from '@ananas/core';
import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? 8099);
const site = process.env.ANANAS_SITE ?? fileURLToPath(new URL('../../../apps/web/dist', import.meta.url));

createApp({ site, searxng: process.env.SEARXNG_URL, news: process.env.ANANAS_NEWS ?? `${SITE_URL}news.json` }).listen(port, () => {
  console.log(`Ananas is running on http://localhost:${port}`);
  if (!process.env.SEARXNG_URL) console.log('Set SEARXNG_URL to search the whole web through your own SearXNG.');
});
