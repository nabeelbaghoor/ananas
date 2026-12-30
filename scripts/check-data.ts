/** Checks data/*.json, so that a small mistake in one line shows up as a clear message in the pull request. */
import fs from 'node:fs';
import { isKnownLanguage } from '@ananas/core';

const PLACE_KINDS = ['web', 'freelance', 'questions', 'developers', 'apps', 'video', 'papers', 'jobs', 'shopping', 'news'];
const problems: string[] = [];
type Row = Record<string, string | undefined>;

function check(file: string, fields: string[], extra: (row: Row, say: (text: string) => void) => void): number {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8')) as Row[];
  const seen = new Set<string>();
  rows.forEach((row, i) => {
    const say = (text: string) => problems.push(`${file}, entry ${i + 1} (${row.name ?? 'no name'}): ${text}`);
    for (const field of fields) if (!row[field]?.trim()) say(`"${field}" is missing`);
    if (row.language && !isKnownLanguage(row.language)) say(`language "${row.language}" is not in packages/core/src/languages.ts`);
    if (row.country && !/^[A-Z]{2}$/.test(row.country)) say(`country must be two capital letters, like "PK"`);
    if (row.name && seen.has(row.name)) say('is listed twice');
    seen.add(row.name ?? '');
    extra(row, say);
  });
  return rows.length;
}

const isLink = (value: string | undefined) => value !== undefined && URL.canParse(value) && /^https?:/.test(value);

const outlets = check('data/news.json', ['name', 'language', 'country', 'homepage', 'feed'], (row, say) => {
  if (!isLink(row.feed)) say('"feed" is not a link');
  if (!isLink(row.homepage)) say('"homepage" is not a link');
});
const places = check('data/places.json', ['name', 'kind', 'country', 'language', 'about', 'search'], (row, say) => {
  if (!isLink(row.search)) say('"search" is not a link');
  if (!row.search?.includes('{q}')) say('"search" needs {q} where the query goes');
  if (row.kind && !PLACE_KINDS.includes(row.kind)) say(`"kind" must be one of ${PLACE_KINDS.join(', ')}`);
  if ((row.about?.length ?? 0) > 120) say('"about" should be one short sentence');
});

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${outlets} news outlets and ${places} places look fine.`);
