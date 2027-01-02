# Help build Ananas

Welcome. This project needs people who know things nobody else here knows: what people read, use and trust where you live. Most of the ways to help need no code.

You can write issues, comments and pull requests in any language.

- [Without code](#without-code)
- [Add a newspaper](#add-a-newspaper)
- [Add a place](#add-a-place)
- [Improve a translation](#improve-a-translation)
- [Set up the code](#set-up-the-code)
- [Add a source](#add-a-source)
- [Change the ranking](#change-the-ranking)
- [Pull requests](#pull-requests)
- [What you can expect from us](#what-you-can-expect-from-us)

## Without code

Every one of these is a form you can fill in on GitHub:

- [A newspaper](https://github.com/nabeelbaghoor/ananas/issues/new?template=newspaper.yml)
- [A place people use in your country](https://github.com/nabeelbaghoor/ananas/issues/new?template=place.yml)
- [A search that went wrong](https://github.com/nabeelbaghoor/ananas/issues/new?template=bad-search.yml)
- [A wrong or strange translation](https://github.com/nabeelbaghoor/ananas/issues/new?template=translation.yml)

## Add a newspaper

Newspapers live in [`data/news.json`](data/news.json). You can edit it on GitHub with the pencil button, no setup needed.

```json
{
  "name": "প্রথম আলো (Prothom Alo)",
  "language": "bn",
  "country": "BD",
  "homepage": "https://www.prothomalo.com",
  "feed": "https://www.prothomalo.com/feed"
}
```

- The name in its own script, with the Latin spelling in brackets.
- `feed` is the RSS or Atom address the newspaper itself offers. Look for "RSS" at the bottom of its site.
- It should publish its own reporting. State media is fine, and so is the opposition. If a country has only one view in the list, adding the other one is a great contribution.
- If you have the code, `npm run news -- --only bn` shows whether the feed works. If not, the checks on your pull request do it for you.

## Add a place

Places live in [`data/places.json`](data/places.json): marketplaces, forums, search engines, app stores, archives. Ananas links straight into their own search with the query already translated.

```json
{
  "name": "크몽 (Kmong)",
  "kind": "freelance",
  "country": "KR",
  "language": "ko",
  "about": "Freelance marketplace",
  "search": "https://kmong.com/search?keyword={q}"
}
```

To find `search`, search for the word `test` on the site and look at the address. Replace `test` with `{q}`. It has to work without logging in. `kind` is one of `web`, `freelance`, `questions`, `developers`, `apps`, `video`, `papers`, `jobs`, `shopping`, `news`.

## Improve a translation

The interface texts are in [`apps/web/src/locales`](apps/web/src/locales), one file per language. The ones we have are first drafts. Write the way people really speak, not word for word from English. Keep the parts in curly brackets, like `{count}`. Where the word changes with the number, give every form your language has: `{count, plural, one {# result} other {# results}}`. English needs two, Russian four, Japanese none. The `#` is the number, and the tests tell you when a form is missing.

For a new language, copy `en.json`, name it with the [two-letter code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes), and translate the texts on the right. It appears in the menu by itself.

## Set up the code

You need [Node](https://nodejs.org) 22 or newer. Nothing else, no keys.

```bash
git clone https://github.com/nabeelbaghoor/ananas
cd ananas
npm install
npm run news        # downloads the headlines once
npm run dev         # http://localhost:5230
```

| Command                               | What it does                                                     |
| ------------------------------------- | ---------------------------------------------------------------- |
| `npm run find -- "tea" --in en,ko,ar` | Search from the terminal. The quickest way to try a source       |
| `npm run check`                       | Everything the pull request checks run: lint, types, tests, data |
| `npm run fix`                         | Fixes formatting                                                 |
| `npm run eval`                        | The ranking benchmark (downloads the model once, 130 MB)         |

[docs/architecture.md](docs/architecture.md) explains where things are and why.

## Add a source

A source is one file in [`packages/core/src/sources`](packages/core/src/sources). This is a complete one:

```ts
import { withParams } from '../http.ts';
import type { PerLanguageSource } from '../types.ts';

export const example: PerLanguageSource = {
  id: 'example',
  name: 'Example Library',
  kind: 'books',
  homepage: 'https://example.org',
  languages: ['ja', 'ko'], // or 'any'
  mode: 'per-language',
  async search({ text, lang, limit }, ctx) {
    const data = await ctx.fetchJson<{ items: { title: string; link: string }[] }>(
      withParams('https://api.example.org/search', { q: text, lang, size: limit }),
    );
    return data.items.map((item) => ({ title: item.title, url: item.link }));
  },
};
```

Then add it to the list in `sources/index.ts` and try it:

```bash
npm run find -- "tea ceremony" --in ja,ko --kind books
```

What makes a good source:

- **It adds something other languages do not have.** A Japanese developer site is worth more than another English one.
- **It is meant to be called.** A public API, free to use, no key. No scraping.
- **It works from a browser.** The API has to send `access-control-allow-origin`. If it does not, set `needsServer: true` and it can still work for people who host Ananas themselves.
- **It is polite.** Use `ctx.fetchJson`, which limits how many requests go to one site at a time.

## Change the ranking

Ranking lives in [`packages/core/src/rank`](packages/core/src/rank). Run `npm run eval` before and after, and put both tables in the pull request. If a change helps real searches but not the benchmark, that is interesting too. Tell us which searches, and maybe the benchmark is what needs fixing.

## Pull requests

- Small is good. One thing per pull request.
- For anything bigger than a small fix, open an issue first, so you do not spend an evening on something that does not fit.
- `npm run check` should pass. If it does not and you cannot see why, open the pull request anyway and ask.
- Say how you tested it. "I searched for X in Korean and saw Y" is perfect.
- You are responsible for what you send, whatever tools you used to write it. Please understand it before you send it.

First pull request ever? Good place for it. Nobody will be annoyed by a question here.

## What you can expect from us

- **An answer within a day,** in your language when we can. If we missed you, write again. That is not rude, it helps.
- **"Can I take this?"** Yes. Say so in the issue and it is yours. If life gets in the way, just tell us. After three quiet weeks it is free for others again, and you can come back any time.
- **Small wishes do not hold up a pull request.** If it makes Ananas better, it goes in, and we polish the rest later. If something has to change, you get the reason, and the exact change where possible.
- **A no comes early and with a reason,** before you put a weekend into it. The usual reason is the one rule everything here follows: no account, no key, no tracking, no server bill.
- **Changes to the build, the workflows and the dependencies** are always made by a maintainer, for safety. Send them anyway. If they are good, they go in with your name on the commit.
- **Big decisions are made in the open.** They start as a post in [Ideas](https://github.com/nabeelbaghoor/ananas/discussions/categories/ideas), stay there for at least a week, and the reason for the decision is written down in the same place.
- **Everybody who helps is named** in the release notes and in the [README](README.md#people). A newspaper, a corrected word or a good bug report counts as much as code.
- **If you keep coming back,** we will ask what you would like to look after: a language, a region, a part of the code. That is how this project gets more maintainers.

Things that are private, like a security problem, go through [SECURITY.md](SECURITY.md). How we treat each other is in the [Code of Conduct](CODE_OF_CONDUCT.md).
