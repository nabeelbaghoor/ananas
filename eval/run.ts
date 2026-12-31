/**
 * Measures how well Ananas ranks results from many languages in one list.
 *
 *   npm run eval                       # the ranking Ananas uses, next to the alternatives
 *   npm run eval -- --model Xenova/multilingual-e5-small --dtype q8
 *
 * Read eval/README.md for what the numbers mean and what they leave out.
 */
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { createEmbedder, type LangCode, MeaningIndex, orderResults, type Result, type Translation } from '@ananas/core';

interface Doc {
  topic: string;
  lang: LangCode;
  title: string;
  text: string;
}
const data: { topics: string[]; languages: LangCode[]; documents: Doc[] } = JSON.parse(
  fs.readFileSync(new URL('./dataset.json', import.meta.url), 'utf8'),
);

const { values } = parseArgs({ options: { model: { type: 'string' }, dtype: { type: 'string' } } });

/** Same random numbers on every run, so two people get the same score. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

interface Situation {
  name: string;
  /** Chance that a language has no good answer at all. */
  junk: number;
  /** Chance that a query translation is about something else entirely. */
  mistranslated: number;
  /** Results English returns. Other languages return 8. */
  english: number;
}
const SITUATIONS: Situation[] = [
  { name: 'Easy: every language has good answers', junk: 0, mistranslated: 0, english: 8 },
  { name: 'Hard: half the languages have only junk, a quarter of the translations are wrong', junk: 0.5, mistranslated: 0.25, english: 8 },
  { name: 'Lopsided: like hard, and English returns more than three times as many results', junk: 0.5, mistranslated: 0.25, english: 28 },
];

const titleOf = new Map(data.documents.map((doc) => [`${doc.topic}|${doc.lang}`, doc.title]));
const embedder = await createEmbedder({ model: values.model, dtype: values.dtype as 'q8' | undefined });
const meaning = new MeaningIndex(embedder);

function takeTurns(results: Result[]): Result[] {
  const place = new Map(data.languages.map((lang, i) => [lang, i]));
  return [...results].sort((a, b) => a.rank - b.rank || (place.get(a.lang) ?? 0) - (place.get(b.lang) ?? 0));
}
const byScore = (results: Result[], scores: number[]) =>
  results
    .map((result, i) => ({ result, score: scores[i] as number }))
    .sort((a, b) => b.score - a.score)
    .map(({ result }) => result);

type Method = (results: Result[], query: string, translations: Translation[]) => Promise<Result[]>;
const METHODS: Record<string, Method> = {
  'Taking turns by language (Translately, 2024)': async (results) => takeTurns(results),
  'Without a model (what Ananas does until ranking by meaning is on)': async (results) => orderResults(results, data.languages),
  'Meaning, original query only': async (results, query) => byScore(results, await meaning.similarities(query, [], results)),
  'Meaning, original and translated query': async (results, query, translations) =>
    byScore(results, await meaning.similarities(query, translations, results)),
  'Same, plus balance (what Ananas does)': async (results, query, translations) =>
    orderResults(results, data.languages, await meaning.similarities(query, translations, results)),
};

const topicOf = (result: Result) => result.concept as string;

console.log(`Model: ${embedder.id}\n${data.documents.length} documents, ${data.languages.length} languages\n`);
for (const situation of SITUATIONS) {
  console.log(`### ${situation.name}\n`);
  console.log('| Ranking | nDCG@10 | Languages in the top 10 | Own language in the top 3 |');
  console.log('| --- | --- | --- | --- |');
  for (const [name, method] of Object.entries(METHODS)) {
    const random = randomFrom(11);
    let ndcg = 0;
    let languages = 0;
    let own = 0;
    let queries = 0;
    for (const topic of data.topics) {
      for (const from of data.languages) {
        const query = titleOf.get(`${topic}|${from}`);
        if (!query) continue;
        const { results, translations } = simulate(topic, from, situation, random);
        const relevant = results.filter((result) => topicOf(result) === topic).length;
        if (relevant === 0) continue;
        const top = (await method(results, query, translations)).slice(0, 10);
        const gain = top.reduce((sum, result, i) => sum + (topicOf(result) === topic ? 1 / Math.log2(i + 2) : 0), 0);
        const best = Array.from({ length: Math.min(10, relevant) }, (_, i) => 1 / Math.log2(i + 2)).reduce((a, b) => a + b, 0);
        ndcg += gain / best;
        languages += new Set(top.map((result) => result.lang)).size;
        own += top.slice(0, 3).filter((result) => result.lang === from).length / 3;
        queries++;
      }
    }
    console.log(
      `| ${name} | ${(ndcg / queries).toFixed(3)} | ${(languages / queries).toFixed(1)} | ${Math.round((own / queries) * 100)}% |`,
    );
  }
  console.log();
}

/** One made-up search: a short list per language, in the order that language's search engine might return. */
function simulate(topic: string, from: LangCode, situation: Situation, random: () => number) {
  const results: Result[] = [];
  const translations: Translation[] = [];
  for (const lang of data.languages) {
    const onlyJunk = lang !== from && random() < situation.junk;
    const wrong = lang !== from && random() < situation.mistranslated;
    const searched = wrong ? (data.topics[Math.floor(random() * data.topics.length)] as string) : topic;
    const query: Translation = {
      lang,
      text: titleOf.get(`${searched}|${lang}`) ?? topic,
      via: lang === from ? 'original' : 'mymemory',
      confidence: lang === from ? 1 : 0.85,
    };
    translations.push(query);
    const docs = data.documents.filter((doc) => doc.lang === lang && !(onlyJunk && doc.topic === topic));
    const first = docs.filter((doc) => doc.topic === searched);
    const rest = shuffle(
      docs.filter((doc) => doc.topic !== searched),
      random,
    );
    const list = [...first, ...rest].slice(0, lang === 'en' ? situation.english : 8);
    list.forEach((doc, rank) => {
      results.push({
        id: `${lang}:${doc.title}`,
        title: doc.title,
        snippet: doc.text,
        url: `https://example.org/${lang}/${doc.topic}`,
        lang,
        kind: 'web',
        source: 'web',
        rank,
        query,
        alsoIn: [],
        score: 0,
        concept: doc.topic,
      });
    });
  }
  return { results, translations };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}
