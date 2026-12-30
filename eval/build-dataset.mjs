// Builds eval/dataset.json from Wikipedia.
//
// Ground truth without human labels: for the query "Tea", the article about tea is relevant
// in every language it exists in, and every other article in the set is not. Queries are
// written in several languages too, so we can see whether a model favours the query language.
//
//   node eval/build-dataset.mjs
import fs from 'node:fs';

const TOPICS = [
  'Pineapple',
  'Desalination',
  'Electric car',
  'Rice',
  'Earthquake',
  'Vaccine',
  'Freelancer',
  'Tea',
  'Black hole',
  'Solar power',
  'Chess',
  'Malaria',
  'Inflation',
  'Volcano',
  'Bicycle',
  'Coffee',
  'Diabetes',
  'Printing press',
  'Association football',
  'Bee',
  'Solar eclipse',
  'Tsunami',
  'Lithium-ion battery',
  'Antibiotic',
  'Cricket',
  'Calligraphy',
  'Silk Road',
  'Penicillin',
  'Wheat',
  'Cotton',
];
const LANGS = ['en', 'zh', 'hi', 'es', 'ar', 'fr', 'pt', 'ru', 'ur', 'id', 'de', 'ja', 'ko', 'tr', 'fa'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function api(lang, params) {
  const url = `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', ...params })}`;
  for (let attempt = 1; attempt <= 8; attempt++) {
    await sleep(700);
    const response = await fetch(url, { headers: { 'user-agent': 'ananas-search-eval/0.1' } }).catch(() => undefined);
    if (response?.ok) return response.json();
    await sleep(Math.max(Number(response?.headers.get('retry-after') ?? 0) * 1000, attempt * 2000));
  }
  throw new Error(`gave up on ${url}`);
}

const titles = Object.fromEntries(LANGS.map((lang) => [lang, new Map()]));
for (const topic of TOPICS) {
  const page = (await api('en', { titles: topic, prop: 'langlinks', lllimit: 'max' })).query.pages[0];
  titles.en.set(page.title, topic);
  for (const link of page.langlinks ?? []) if (titles[link.lang]) titles[link.lang].set(link.title, topic);
}

const documents = [];
for (const lang of LANGS) {
  const all = [...titles[lang].keys()];
  for (let start = 0; start < all.length; start += 20) {
    const data = await api(lang, {
      titles: all.slice(start, start + 20).join('|'),
      prop: 'extracts',
      exintro: '1',
      explaintext: '1',
      exlimit: 'max',
      exchars: '300',
    });
    for (const page of data.query.pages) {
      const topic = titles[lang].get(page.title);
      const text = (page.extract ?? '').replace(/\s+/g, ' ').trim();
      if (topic && text.length > 40) documents.push({ topic, lang, title: page.title, text });
    }
  }
  console.log(lang, documents.filter((doc) => doc.lang === lang).length);
}

const file = new URL('./dataset.json', import.meta.url);
const rows = documents.map((doc) => `    ${JSON.stringify(doc)}`).join(',\n');
fs.writeFileSync(
  file,
  `{\n  "source": "Wikipedia, CC BY-SA 4.0. First sentences of each article.",\n  "topics": ${JSON.stringify(TOPICS)},\n  "languages": ${JSON.stringify(LANGS)},\n  "documents": [\n${rows}\n  ]\n}\n`,
);
console.log(documents.length, 'documents');
