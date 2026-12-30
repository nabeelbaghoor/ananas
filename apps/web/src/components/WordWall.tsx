/** How people around the world say "ananas". From the titles of the Wikipedia article in each language. */
const WORDS: [lang: string, word: string][] = [
  ['ru', 'ананас'],
  ['ur', 'انناس'],
  ['hi', 'अनानास'],
  ['fr', 'ananas'],
  ['he', 'אננס'],
  ['el', 'ανανάς'],
  ['ar', 'أناناس'],
  ['am', 'አናናስ'],
  ['hu', 'ananász'],
  ['ta', 'அன்னாசி'],
  ['sw', 'nanasi'],
  ['fa', 'آناناس'],
  ['id', 'nanas'],
  ['pa', 'ਅਨਾਨਾਸ'],
  ['lt', 'ananasas'],
  ['te', 'అనాస'],
  ['si', 'අන්නාසි'],
  ['pt', 'ananás'],
  ['ckb', 'ئەنەناس'],
  ['mr', 'अननस'],
  ['kn', 'ಅನಾನಸ್'],
  ['mg', 'mananasy'],
  ['yi', 'אנאנאס'],
  ['et', 'ananass'],
  ['ln', 'ananási'],
  ['eu', 'anana'],
  ['ga', 'anann'],
];

/** Pressing a word searches for it, in that language. */
export function WordWall({ onPick }: { onPick: (word: string) => void }) {
  return (
    <div className="wall">
      {WORDS.map(([lang, word]) => (
        <button type="button" key={lang} lang={lang} onClick={() => onPick(word)}>
          {word}
        </button>
      ))}
      <button type="button" className="odd" lang="en" onClick={() => onPick('pineapple')}>
        pineapple
      </button>
    </div>
  );
}
