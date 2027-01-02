# How Ananas is built

```
packages/core     The search engine. Plain TypeScript, runs in browsers and in Node.
packages/cli      npm run find
packages/server   Optional. Serves the site and passes searches on to your own SearXNG.
apps/web          The website: the search and the chat. React, static files only.
data              Newspapers and local places. Meant to be edited by everybody.
scripts           Builds the news index, checks the data files.
eval              The ranking benchmark.
```

`search()` in [packages/core/src/search.ts](../packages/core/src/search.ts) is the whole search in one function. Start reading there. The chat is `ask()` in [packages/core/src/ask/ask.ts](../packages/core/src/ask/ask.ts), and it uses the search.

## 1. Translate the query

A search query is short, and that makes it hard to translate. "Apple" can be a fruit or a company. So the translators are asked in this order, and each one only gets the languages that are still missing:

1. **Wikipedia.** If the query is the title of an article, the same article in Korean has the word Koreans really use. This is better than machine translation for names, things and ideas, and it is free.
2. **Your browser.** Chrome and Edge can translate on the device. It is used when the language is already there.
3. **MyMemory**, a public translation service with a free daily allowance. Everybody behind one internet address shares it, so your browser remembers the answers of the last week and nothing is asked twice. When the day is used up it is left alone for 15 minutes. When a language could not be translated, the page says so and searches there with the words you typed.
4. **The original words**, with little confidence. This still finds "Rust" or "Toyota", which are written the same everywhere.

Every translation carries a confidence between 0 and 1. Ranking uses it, so results of a doubtful translation have to be better to get to the top.

## 2. Ask every source in every language

Each source is one file with one function. They all run at the same time and results show up as they arrive. A source that is slow or down never blocks the others. The page says which ones did not answer.

## 3. Merge

The same page found twice becomes one result. So does the same concept in several languages: the Wikipedia articles on desalination in Korean, Russian and Hindi share a Wikidata number, so you get one result with links to the others.

## 4. Rank

**Without the model**, we compare words. Every result is compared with the question in its own language: a German page with the German translation, a Japanese page with the Japanese one. Small words such as "how", "why" and "make" do not count, endings may differ (dream, dreaming), and a word in the title counts more than one in the text. Results that share no important word with the question go to the end. A source where most results fit is trusted more than one with a single lucky hit. Each source's own order settles the rest. The code is in [words.ts](../packages/core/src/rank/words.ts), and the lists of small words are the easiest place to improve it for your language.

**With the model**, a small multilingual embedding model ([Bekko a8m](https://huggingface.co/hotchpotch/bekko-embedding-v1-a8m), MIT) turns the query and every result into a vector. Texts that mean the same thing are close together, whatever language they are in. We compare each result with two versions of the query, the one you typed and its translation into the language of the result, and take the average. That is more reliable than either one, and a wrong translation cannot do much harm.

In both cases there is a small cost for each result that repeats a language or a source on the first page. A clearly better result still wins. Equally good ones take turns.

The numbers behind these choices are in [eval/README.md](../eval/README.md).

## 5. Show it

Titles are translated for reading, in the browser if it can, and the original is always shown with them. Results are never presented as if they had been written in your language.

## The chat

A small language model knows a little about everything and is wrong a lot. So it does not have to know the answer. It has to read.

1. **Work out what to look up.** The model turns the question into an article title and a few search words, both in English, because that is the language small models are best at. "And in Korea?" becomes a full question again. A greeting or a poem is not looked up.
2. **Search** in every language you picked, with `search()`. What Wikipedia cannot translate, the model does.
3. **Read.** The article about the thing itself is opened in several languages, together with the other good ones. Every paragraph is compared with the question by meaning, and the best paragraphs of six pages stay. A page in a language that is there already, or about the same thing, has to be a bit better than the next one.
4. **Write.** The model gets those paragraphs, whatever language they are in, and writes in the language of the question.
5. **Show where it comes from.** Small models forget to name their sources, or make them up. So the model does not get to do it. Each sentence is compared with every paragraph it was given, by meaning and by the numbers in it, and gets the number of the page that says the same. A sentence without a number is something the model said by itself.

The writer is [Qwen 3.5 with 2 billion parameters](https://huggingface.co/onnx-community/Qwen3.5-2B-ONNX-OPT) (Apache 2.0). It runs on the graphics chip through WebGPU, in a worker. Its next smaller sibling is half the download, and it translated "dream" into Arabic as "eat". It is good in the big languages and weak in others: its Urdu is poor. A better small model is the easiest way to make the chat better, and it is one line in [models.ts](../apps/web/src/chat/models.ts).

Phones, and computers without WebGPU, do not write. They look the question up by its important words and show the paragraphs themselves, found by meaning if you download the ranking model (130 MB).

The page is `apps/web/chat/index.html`, published at `ananas.earth/chat/`. GitHub Pages gives each repository one address, so [nabeelbaghoor/ananas-chat](https://github.com/nabeelbaghoor/ananas-chat) holds a tiny page for `chat.ananas.earth` that runs the code from there. It never has to be updated.

## News

Newspapers do not allow web pages to read their feeds directly. So a GitHub Action reads all feeds in `data/news.json` every few hours and publishes one small file with titles, links and short summaries. Your browser downloads that file with your first search and looks through it locally. The start page only needs the newest headline of each language, so those have their own tiny file, `now.json`.

## What leaves your browser

There is no Ananas server, no cookie and no analytics. Translations of your searches and of titles are kept in your browser for a week (`ananas.translations` in its local storage) and are never sent anywhere. The search itself is a list of requests from your browser to others, and they can see your address and your query like any site you visit:

| Who                                                                   | What they get                                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Wikipedia, MyMemory                                                   | The query, to translate it. MyMemory is only asked when Wikipedia and your browser do not know.               |
| The sources in the [README](../README.md#where-the-results-come-from) | The translated query                                                                                          |
| MyMemory                                                              | The titles of the first few results that you can see, if your browser cannot translate them itself            |
| Hugging Face                                                          | A model download, if you turn on ranking by meaning or get the model for the chat. Not your queries.          |
| GitHub Pages                                                          | The visit to the website. Not your queries: they are after the `#` in the address, which browsers never send. |
| Google Translate                                                      | Only when you press "Read in ..." on a result                                                                 |

Ranking by meaning and the news search happen on your device. So does the chat: your questions, the answers and the conversation stay in your browser, and the others only see the few words that are looked up. Without the model those are the important words of your question.
