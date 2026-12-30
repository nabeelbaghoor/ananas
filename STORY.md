# Why Ananas exists

When I was a kid I thought there should be a browser that does not care about language.

You search for something in your language, and you get results in that language. Nothing tells you that there were millions of other pages, in other languages, that you were not shown. DuckDuckGo made search that does not care who you are. I wanted search that does not care which language you speak.

It sounds like a small thing. I think it is one of the biggest walls between people. Those who read English and those who do not live on two different internets, and neither side knows what the other one is talking about.

I felt it in three places.

**Software and marketplaces.** My brother worked with Korean clients, and through him I found a Korean site I had never heard of. It was amazing. I build software for a living and I search all day, and still I only learned about it because of my brother. There must be thousands of these, in every country, invisible to everyone outside.

**News.** I pay for Telegram so it can translate channels from other countries. It is the purest news I can get. The outlets in my own country show me the world the way they want me to see it, and they leave things out. When I read what people somewhere else tell each other, in their own words, the story changes.

**Knowledge.** Somebody has already written the answer to your question. Maybe in Portuguese, maybe in Persian. You will never know.

## First try: a Chrome extension

I started small, with a Chrome extension in January 2023. It worked, somehow, but not well.

## Second try: Translately

In October 2024 I tried again and built a real website, translately.co. You typed a query, it translated it into the biggest languages, asked Google in each of them, and showed one list: Russian result #1, Chinese #1, English #1, then Russian #2, Chinese #2, and so on.

It was almost what I had imagined as a kid. Maybe 90%. I showed it to people and they liked it.

Then I hit the interesting problem. Taking turns is not ranking. Why should the first Russian result be above the first English one? A friend who does research gave me the idea that changed how I saw it: stop sorting by language, and sort by meaning. Bring all the results to one common ground, compare what they say with what the person asked, and forget which language they came from.

I did not get to build that part. Every search cost money, for the search and for the translation, and the bill grew with every person who liked it. I talked to several friends and partners about building it together. Everybody liked the idea, and every time we stopped at the same question: how does this make money? We never found an answer. So I stopped, and I lost the domain.

## Third try: this one

I make my living from [my software studio](https://www.nullstud.io/) and [a voice AI company](https://www.voice-dash.com/) now. So this time I dropped the question. Ananas does not have to make money.

That changes what it can be.

- It is **open source**, so anybody in the world can help. That matters here more than in most projects, because no single person knows what the internet looks like in 40 languages.
- It has **no keys and no server bill**. The search runs in your browser and uses open sources. There is nothing for me to switch off when it gets popular.
- It **ranks by meaning**, on your own device. The part I never got to build in 2024 is now the heart of it.

(The service Translately was built on, Google's Custom Search JSON API, closed to new customers and shuts down for everybody on 1 January 2027. I am happy we do not need it.)

## The name

Translately sounded like a translation tool, and translation is only the engine. So I looked for a word that already is what this project wants to be. "Ananas" is almost the same word from Russian to Urdu to Swahili. English is the one that calls it "pineapple".

If you search the world in English only, you miss the ananas.

## What I want

A kid in Lahore, a freelancer in Seoul and a nurse in Lima type the same question, each in their own language, and get the same best answers. No matter who wrote them, or where.

If you want that too, [come and help](CONTRIBUTING.md). You can write to us in any language.

Nabeel Hassan
