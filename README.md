<p align="center">
  <a href="https://ananas.earth/"><img src="docs/images/card.png" alt="Ananas: search every language at once" width="820"></a>
</p>

<p align="center">
  <a href="https://ananas.earth/"><b>Try it in your browser</b></a> ·
  <a href="https://chat.ananas.earth/"><b>Chat with it</b></a> ·
  <a href="STORY.md">Why I built it</a> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Help build it</a> ·
  <a href="https://github.com/nabeelbaghoor/ananas/discussions">Discussions</a>
</p>

# Ananas

**Type in your own language. Ananas searches in 40 languages and puts the best answers in one list.**

In more than 60 languages a pineapple is some kind of "ananas". English calls it something else. So if you search only in English, you miss what everybody else wrote about it.

The same happens with everything you look up. About half of all websites are in English, and most people on earth do not speak it. A search engine shows you your own language, and stays quiet about the rest. You never find out that Korea has its own freelance marketplaces, that a paper in Persian answered your question, or how a newspaper in Kyiv, Dhaka or Santiago tells today's story.

Ananas translates your query, asks every language at the same time, and sorts all the answers together by what they mean.

![Searching for desalination. The results mix English, Russian, Japanese, Spanish and Hebrew pages in one list, with links into local search engines on the side.](docs/images/search.jpg)

## Or just ask

[chat.ananas.earth](https://chat.ananas.earth/) is the same thing as a conversation. You ask in your language. It looks the question up in all the others, reads the best pages and writes the answer in yours, with a number behind every statement that a page supports, so you can check it.

![The question Why is Mount Fuji sacred, looked up in ten languages. The answer carries the numbers and languages of its sources, and the list below it has pages in French, English, Spanish, Chinese and Arabic.](docs/images/chat.jpg)

The language model runs on your own computer. You download it once (1.5 GB), and after that there is no account, no key and no limit, and nobody reads along. It is a small model, so it is wrong more often than the big ones that run in data centers. That is what the numbers are for. A phone cannot run it and shows you the best passages instead.

## What it does

- **One search, up to 15 languages at a time, one list.** Not one tab per language.
- **Ranks by meaning.** A small multilingual model runs on your own device and compares every result with your query, whatever language it is in. You turn it on once (130 MB).
- **No API keys and no account.** Everything uses open sources that anybody may call.
- **Private.** The website is static. There is no Ananas server that could see what you search, and no tracking. [What leaves your browser](docs/architecture.md#what-leaves-your-browser) is written down.
- **World news from the source.** Headlines from more than 80 newspapers in 38 languages, in their own words, refreshed every few hours.
- **Doors into the local web.** Links into the places people in each country really use, like Kmong, Naver, Coconala or Mostaql, with your query already translated.
- **An interface in 15 languages**, right to left included.

## Try it

**In the browser:** [ananas.earth](https://ananas.earth/) to search, [chat.ananas.earth](https://chat.ananas.earth/) to ask

**In the terminal** (Node 22 or newer):

```bash
git clone https://github.com/nabeelbaghoor/ananas && cd ananas && npm install
npm run find -- "freelance marketplace" --in en,ko,ja,ru,ar --meaning
```

**On your own computer, with the big web search engines too:** the compose file starts Ananas together with [SearXNG](https://github.com/searxng/searxng), which can ask Google, Bing, Yandex, Naver and many more without a key.

```bash
docker compose up --build   # then open http://localhost:8099
```

## How it works

```mermaid
flowchart LR
  Q["Your query"] --> T["Translate<br>Wikipedia titles, then your browser,<br>then MyMemory"]
  T --> S["Search every source<br>in every language at once"]
  S --> M["Merge duplicates<br>and the same thing<br>in several languages"]
  M --> R["Rank by meaning<br>on your device"]
  R --> L["One list"]
```

The hard part is the last step. If you have the ten best Russian results and the ten best Korean ones, which goes first?

My first version took turns: Russian #1, Chinese #1, English #1, Russian #2 and so on. It looks fair, but when a language has nothing good to say, its junk still gets a place at the top. Ananas compares meanings instead. On our small benchmark (439 texts, 15 languages, 30 topics, higher is better):

| nDCG@10                | Every language has good answers | Half of them only have junk | Same, and English floods the list |
| ---------------------- | ------------------------------- | --------------------------- | --------------------------------- |
| Taking turns           | 0.979                           | 0.515                       | 0.512                             |
| **Ananas, by meaning** | **1.000**                       | **0.964**                   | **0.958**                         |

It is a synthetic test and the first column is easier than real life. [eval/README.md](eval/README.md) says exactly what it leaves out, and `npm run eval` runs it on your computer.

## Where the results come from

| Kind          | Sources                                                                                 |
| ------------- | --------------------------------------------------------------------------------------- |
| Web           | [Mwmbl](https://mwmbl.org), a non-profit search engine, and optionally your own SearXNG |
| Encyclopedias | Wikipedia in every language                                                             |
| News          | [Newspapers' own feeds](data/news.json)                                                 |
| Apps          | Apple App Store, in each country's store                                                |
| Papers        | DOAJ, Europe PMC                                                                        |
| Code          | GitHub, Qiita                                                                           |
| Discussions   | Stack Overflow in 5 languages, Hacker News, Lemmy                                       |
| Books         | Open Library                                                                            |
| Local places  | [Sites people use in each country](data/places.json)                                    |

Is a source you love missing? A new one is usually a file of about 30 lines. [Here is how](CONTRIBUTING.md#add-a-source).

## Help build it

This only works if people from everywhere build it. I know what people use in Pakistan. I do not know what people use in Peru, Poland or Vietnam. You do.

You do not need to write code:

- **[Tell us where people in your country look for things](https://github.com/nabeelbaghoor/ananas/issues/new?template=place.yml)**: marketplaces, forums, app stores, archives.
- **[Add a newspaper](https://github.com/nabeelbaghoor/ananas/issues/new?template=newspaper.yml)** you trust, in any language.
- **[Check the interface in your language](CONTRIBUTING.md#improve-a-translation)**. The translations are first drafts and need a native speaker.
- **[Send a search that went wrong](https://github.com/nabeelbaghoor/ananas/issues/new?template=bad-search.yml)**. These are the most useful reports we get.

If you do write code, start with the [good first issues](https://github.com/nabeelbaghoor/ananas/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). You can write issues and comments in any language. That is the whole point.

## The story

I have wanted this since I was a kid. I built it as a Chrome extension, then as a website called Translately that people liked and that got too expensive to run. Now it is open source and costs nothing to run. [The whole story is here](STORY.md).

## People

Everybody who made Ananas better, newest last. Code, newspapers, places, translations and good bug reports all count.

| Who                                               | From     | What                                                               |
| ------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| [Nabeel Hassan](https://github.com/nabeelbaghoor) | Pakistan | Started it, looks after it                                         |
| [SHOOP111](https://github.com/SHOOP111)           |          | Tested it with the Orca screen reader and found what it said wrong |

There is a lot of room in this table. [Here is how to get into it.](CONTRIBUTING.md)

## Thanks

Ananas stands on work that others gave away: [Mwmbl](https://github.com/mwmbl/mwmbl), [Wikipedia and Wikidata](https://www.wikimedia.org), [MyMemory](https://mymemory.translated.net), the [Bekko](https://huggingface.co/hotchpotch/bekko-embedding-v1-a8m) embedding model, [Qwen](https://huggingface.co/Qwen), which writes the answers in the chat, [Transformers.js](https://github.com/huggingface/transformers.js), [SearXNG](https://github.com/searxng/searxng) and every source in the table above.

[MIT licence](LICENSE). The benchmark texts come from Wikipedia and are under CC BY-SA 4.0.
