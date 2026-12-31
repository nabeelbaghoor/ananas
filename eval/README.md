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
| Without a model (Ananas until ranking by meaning is on)      | 1.000     | 0.859     | 0.853     |
| Meaning, compared with the original query only               | 0.948     | 0.934     | 0.931     |
| Meaning, compared with the original and the translated query | 1.000     | 0.967     | 0.962     |
| **The same, with turns for equally good results (Ananas)**   | **1.000** | **0.964** | **0.958** |

The last step costs a little on paper. We keep it, because a first page with ten equally good English results is exactly what this project is against.

Without a model, Ananas compares words: how many important words of the question, in the language of the result, are in the title or the text. Before, it only looked at the place of a result in its own list, and the same row was 0.980, 0.661 and 0.655.

Models, compared with the original query only: Bekko a8m 0.916, MiniLM-L12 multilingual 0.828, E5 small multilingual 0.776.

We also tried to correct for the fact that models score some languages higher than others, by looking at each language's scores separately. It made things worse when one language returns many more results. If you have a better idea, please try it.

## Real searches

The benchmark above did not show how bad the first page was without a model, so we also recorded 22 real searches, from "how to make soap" to "چائے بنانے کا طریقہ" (how to make tea), with everything the sources and the translators returned. The meaning model was the judge: a result is good from 0.5 and junk below 0.3.

| First ten results, on average | nDCG@10 | Good | Junk | Languages |
| ----------------------------- | ------- | ---- | ---- | --------- |
| Place in the list only        | 0.368   | 1.9  | 4.8  | 8.4       |
| **Comparing words (Ananas)**  | 0.812   | 6.6  | 0.3  | 6.2       |
| Ranking by meaning            | 0.936   | 8.1  | 0.0  | 6.3       |

Read it with care. The judge is a model, not a person, and it is the same model that makes the last row, so that row has an advantage. We chose the settings on these searches, so expect a little less on new ones. The recordings are not in the repository, because they are full of other people's texts.

## What this does not tell you

- **It is not real search.** The texts are clean first sentences. Real results are messy.
- **The easy column is too easy.** The query translations are the titles of the same articles, so the match is almost given.
- **It is small.** 30 topics cannot show small differences. Do not trust the third digit.
- **15 languages are not 40**, and the ones missing are the ones models know least about.

A benchmark with real queries and real results, judged by people who speak the language, is on the [roadmap](../ROADMAP.md). If you speak a language that is not English, you can help with that without writing code.
