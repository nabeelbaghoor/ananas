import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ananas-'));
const asked: string[] = [];
const server = createApp({
  site: path.join(folder, 'site'),
  searxng: 'http://searxng:8080',
  fetch: (async (url: URL) => {
    asked.push(String(url));
    return Response.json({ results: [{ title: '크몽', url: 'https://kmong.com' }], secret: 'x' });
  }) as unknown as typeof fetch,
});
let base = '';

beforeAll(async () => {
  fs.mkdirSync(path.join(folder, 'site'));
  fs.writeFileSync(path.join(folder, 'site', 'index.html'), '<h1>Ananas</h1>');
  fs.writeFileSync(path.join(folder, 'private.txt'), 'private');
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  fs.rmSync(folder, { recursive: true });
});

describe('server', () => {
  it('serves the site', async () => {
    expect(await (await fetch(base)).text()).toContain('Ananas');
  });

  it('never serves files outside the site folder', async () => {
    expect((await fetch(`${base}/..%2fprivate.txt`)).status).toBe(404);
  });

  it('passes a search on, with only the results in the answer', async () => {
    const answer = await fetch(`${base}/api/searxng?q=${encodeURIComponent('프리랜서')}&language=ko&engines=anything`);
    expect(await answer.json()).toEqual({ results: [{ title: '크몽', url: 'https://kmong.com' }] });
    expect(asked[0]).toMatch(/^http:\/\/searxng:8080\/search\?/);
    expect(asked[0]).not.toContain('engines');
  });

  it('refuses unknown languages, empty queries and other methods', async () => {
    expect((await fetch(`${base}/api/searxng?q=x&language=../`)).status).toBe(400);
    expect((await fetch(`${base}/api/searxng?language=ko`)).status).toBe(400);
    expect((await fetch(base, { method: 'POST' })).status).toBe(405);
  });
});
