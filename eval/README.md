# The ranking benchmark

```bash
npm run eval
```

**The question:** we have lists of results in many languages. How well does a method put them into one list?

**The data:** the first sentences of 439 Wikipedia articles, on 30 topics (from tea to earthquakes) in 15 languages. `build-dataset.mjs` made `dataset.json`. The texts are under CC BY-SA 4.0.

**The test:** for each topic we pretend that every language returned a list. The right topic is a good answer, a closely related one is not. A good ranking has the good answers at the top. We measure that with nDCG@10: 1 is perfect.

Three situations:

- **Easy:** every language has good answers.
- **Hard:** half of the languages only return junk, and a quarter of the query translations are wrong.
- **Lopsided:** like hard, and English returns more than three times as many results as the others.

## Results

| nDCG@10                                                      | Easy      | Hard      | Lopsided  |
| ------------------------------------------------------------ | --------- | --------- | --------- |
| Taking turns (Translately, 2024)                             | 0.979     | 0.515     | 0.512     |
| Without a model (Ananas until ranking by meaning is on)      | 0.980     | 0.661     | 0.655     |
| Meaning, compared with the original query only               | 0.948     | 0.934     | 0.931     |
| Meaning, compared with the original and the translated query | 1.000     | 0.967     | 0.962     |
| **The same, with turns for equally good results (Ananas)**   | **1.000** | **0.964** | **0.958** |

The last step costs a little on paper. We keep it, because a first page with ten equally good English results is exactly what this project is against.

Without a model, the first page depends on how much each repeated language costs. With a cost of 0.05 instead of 0.15 the same row is 0.846, 0.598 and 0.593, and in real searches English filled the first seven places, because it has the most sources and needs no translation.

Models, compared with the original query only: Bekko a8m 0.916, MiniLM-L12 multilingual 0.828, E5 small multilingual 0.776.

We also tried to correct for the fact that models score some languages higher than others, by looking at each language's scores separately. It made things worse when one language returns many more results. If you have a better idea, please try it.

## What this does not tell you

- **It is not real search.** The texts are clean first sentences. Real results are messy.
- **The easy column is too easy.** The query translations are the titles of the same articles, so the match is almost given.
- **It is small.** 30 topics cannot show small differences. Do not trust the third digit.
- **15 languages are not 40**, and the ones missing are the ones models know least about.

A benchmark with real queries and real results, judged by people who speak the language, is on the [roadmap](../ROADMAP.md). If you speak a language that is not English, you can help with that without writing code.
