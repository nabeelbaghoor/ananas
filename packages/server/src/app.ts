import fs from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { isKnownLanguage } from '@ananas/core';

export interface ServerOptions {
  /** Folder with the built web app. */
  site: string;
  /** Address of your SearXNG, for example http://searxng:8080 */
  searxng?: string;
  /** Where to get the news index when the site folder has none. */
  news?: string;
  fetch?: typeof fetch;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};
const NEWS_FRESH_MS = 60 * 60 * 1000;

/**
 * Serves the web app and passes searches on to your own SearXNG.
 *
 * It exists for one reason: SearXNG does not let web pages call it directly. Nothing is logged
 * and nothing is stored. It only ever talks to the two addresses in the options.
 */
export function createApp(options: ServerOptions) {
  const doFetch = options.fetch ?? fetch;
  const root = path.resolve(options.site);
  let news: { body: string; at: number } | undefined;

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.method !== 'GET' && request.method !== 'HEAD') return send(response, 405, 'Only GET is supported');
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname === '/api/searxng') return searxng(url, response);
    if (url.pathname === '/api/health')
      return send(response, 200, JSON.stringify({ ok: true, searxng: Boolean(options.searxng) }), '.json');
    return file(url.pathname, response);
  }

  async function searxng(url: URL, response: ServerResponse): Promise<void> {
    const query = url.searchParams.get('q')?.trim();
    const language = url.searchParams.get('language') ?? '';
    if (!options.searxng) return send(response, 503, 'SEARXNG_URL is not set');
    if (!query || query.length > 400 || !isKnownLanguage(language)) return send(response, 400, 'Needs q and a known language');
    const target = new URL('/search', options.searxng);
    target.search = new URLSearchParams({ q: query, language, format: 'json', safesearch: '1' }).toString();
    const answer = await doFetch(target, { signal: AbortSignal.timeout(12_000) });
    if (!answer.ok) {
      const help =
        answer.status === 403
          ? 'SearXNG refused. Is "json" listed under search.formats in its settings?'
          : `SearXNG answered ${answer.status}`;
      return send(response, 502, help);
    }
    const { results = [] } = (await answer.json()) as { results?: unknown[] };
    send(response, 200, JSON.stringify({ results: results.slice(0, 20) }), '.json');
  }

  async function file(pathname: string, response: ServerResponse): Promise<void> {
    let wanted: string;
    try {
      wanted = path.resolve(root, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`);
    } catch {
      return send(response, 400, 'Bad address');
    }
    if (wanted !== root && !wanted.startsWith(root + path.sep)) return send(response, 404, 'Not found');
    try {
      const body = await fs.readFile(wanted);
      const forever = path.dirname(wanted).endsWith(`${path.sep}assets`);
      return send(response, 200, body, path.extname(wanted), forever ? 'public, max-age=31536000, immutable' : 'no-cache');
    } catch {
      if (pathname === '/news.json' && options.news) return sendNews(options.news, response);
      return send(response, 404, 'Not found');
    }
  }

  async function sendNews(from: string, response: ServerResponse): Promise<void> {
    if (!news || Date.now() - news.at > NEWS_FRESH_MS) {
      const answer = await doFetch(from, { signal: AbortSignal.timeout(20_000) });
      if (!answer.ok && !news) return send(response, 502, 'No news right now');
      news = { body: answer.ok ? await answer.text() : (news?.body ?? ''), at: Date.now() };
    }
    send(response, 200, news.body, '.json');
  }

  return createServer((request, response) => {
    handle(request, response).catch(() => {
      if (!response.headersSent) send(response, 502, 'The other side did not answer');
      else response.end();
    });
  });
}

function send(response: ServerResponse, status: number, body: string | Uint8Array, type = '.txt', cache = 'no-store'): void {
  response.writeHead(status, {
    'content-type': TYPES[type] ?? 'text/plain; charset=utf-8',
    'cache-control': cache,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });
  response.end(response.req.method === 'HEAD' ? undefined : body);
}
