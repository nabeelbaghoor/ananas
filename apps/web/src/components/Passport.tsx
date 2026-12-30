import { getLanguage, type Result, type Translation } from '@ananas/core';
import { languageName, useText } from '../i18n.ts';

interface Props {
  translations: Translation[];
  results: Result[];
  only: string | undefined;
  reader: string;
  onOnly: (lang: string | undefined) => void;
}

/** Your query in every language, with how much each one found. Press one to see only that language. */
export function Passport({ translations, results, only, reader, onOnly }: Props) {
  const t = useText();
  const count = new Map<string, number>();
  for (const result of results) count.set(result.lang, (count.get(result.lang) ?? 0) + 1);
  return (
    <div className="passport">
      {translations.map(({ lang, text, via }) => (
        <button
          type="button"
          key={lang}
          className="stamp"
          aria-pressed={only === lang}
          title={`${languageName(lang, reader)}${via === 'original' ? '' : ` (${via})`}`}
          onClick={() => onOnly(only === lang ? undefined : lang)}
        >
          <span className="stamp-lang" lang={lang}>
            {getLanguage(lang).name}
          </span>
          <span className="stamp-text" lang={lang} dir="auto">
            {text}
          </span>
          <span className="stamp-count">{count.get(lang) ?? 0}</span>
        </button>
      ))}
      {only && (
        <button type="button" className="clear" onClick={() => onOnly(undefined)}>
          {t('all')}
        </button>
      )}
    </div>
  );
}
