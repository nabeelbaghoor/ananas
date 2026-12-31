/** The question every child asks, in its own words. */
const WORDS: [lang: string, word: string][] = [
  ['ru', 'почему'],
  ['ur', 'کیوں'],
  ['zh', '为什么'],
  ['es', 'por qué'],
  ['hi', 'क्यों'],
  ['ar', 'لماذا'],
  ['fr', 'pourquoi'],
  ['ko', '왜'],
  ['en', 'why'],
  ['sw', 'kwa nini'],
  ['el', 'γιατί'],
  ['ja', 'なぜ'],
  ['tr', 'neden'],
  ['ta', 'ஏன்'],
  ['de', 'warum'],
  ['bn', 'কেন'],
  ['vi', 'tại sao'],
  ['fa', 'چرا'],
  ['th', 'ทำไม'],
  ['id', 'mengapa'],
];

/** Pressing a word starts a question with it. */
export function WhyWall({ onPick }: { onPick: (start: string) => void }) {
  return (
    <div className="wall">
      {WORDS.map(([lang, word]) => (
        <button type="button" key={lang} lang={lang} className={lang === 'en' ? 'odd' : undefined} onClick={() => onPick(`${word} `)}>
          {word}
        </button>
      ))}
    </div>
  );
}
