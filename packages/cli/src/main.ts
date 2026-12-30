import { parseArgs } from 'node:util';
import { createEmbedder, DEFAULT_LANGUAGES, getLanguage, isKnownLanguage, type Kind, LANGUAGES, SITE_URL, search } from '@ananas/core';

const HELP = `Search every language at once, from the terminal.

  npm run find -- "pineapple"
  npm run find -- "how do heat pumps work" --in en,ja,de,ko
  npm run find -- "invoice app" --kind apps
  npm run find -- "electric cars" --meaning

  --in <codes>     languages to search, separated by commas (default: ${DEFAULT_LANGUAGES.join(',')})
  --from <code>    language of your query (default: detected)
  --kind <kinds>   web, reference, news, apps, papers, code, questions, books
  --meaning        rank by meaning (downloads a 130 MB model once)
  --server <url>   use a running Ananas server, for sources that need one
  --top <n>        how many results to show (default 15)
  --json           print the full answer as JSON
  --languages      list the languages Ananas knows`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    in: { type: 'string' },
    from: { type: 'string' },
    kind: { type: 'string' },
    meaning: { type: 'boolean' },
    server: { type: 'string' },
    top: { type: 'string', default: '15' },
    json: { type: 'boolean' },
    languages: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (values.languages) {
  for (const lang of LANGUAGES) console.log(`${lang.code}  ${lang.english.padEnd(14)} ${lang.name}`);
  process.exit(0);
}
const query = positionals.join(' ').trim();
if (values.help || !query) {
  console.log(HELP);
  process.exit(query || values.help ? 0 : 1);
}

const languages = values.in?.split(',').map((code) => code.trim()) ?? [...DEFAULT_LANGUAGES];
const unknown = [...languages, ...(values.from ? [values.from] : [])].filter((code) => !isKnownLanguage(code));
if (unknown.length > 0) {
  console.error(`I don't know ${unknown.join(', ')}. See: npm run find -- --languages`);
  process.exit(1);
}

const started = Date.now();
const response = await search(
  { query, from: values.from, languages, kinds: values.kind?.split(',') as Kind[] | undefined },
  { server: values.server, dataUrl: process.env.ANANAS_DATA ?? SITE_URL, embedder: values.meaning ? await createEmbedder() : undefined },
);

if (values.json) {
  console.log(JSON.stringify(response, null, 2));
} else {
  const color = process.stdout.isTTY ? (code: number, text: string) => `\x1b[${code}m${text}\x1b[0m` : (_: number, text: string) => text;
  console.log(response.translations.map(({ lang, text, via }) => `${color(33, lang)} ${text} ${color(90, `(${via})`)}`).join('  '));
  console.log();
  for (const result of response.results.slice(0, Number(values.top))) {
    const also = result.alsoIn.length > 0 ? color(90, `  also in ${[...new Set(result.alsoIn.map((item) => item.lang))].join(' ')}`) : '';
    console.log(`${color(33, getLanguage(result.lang).name)} ${color(1, result.title)}${also}`);
    if (result.snippet) console.log(`  ${result.snippet.slice(0, 160)}`);
    console.log(color(90, `  ${result.url}  [${result.source}]`));
  }
  const failed = new Set(response.failures.map((failure) => failure.source));
  console.log(
    `\n${response.results.length} results in ${((Date.now() - started) / 1000).toFixed(1)} s${failed.size > 0 ? `. No answer from: ${[...failed].join(', ')}` : ''}`,
  );
}
