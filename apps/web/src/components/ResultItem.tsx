import { getLanguage, type Result, SOURCES } from '@ananas/core';
import { countryName, languageName, useText } from '../i18n.ts';
import type { Readable } from '../useReader.ts';

const sourceNames = new Map(SOURCES.map((source) => [source.id, source.name]));

/** Opens the page through Google Translate. Nothing is sent there until somebody presses the link. */
export const translatedPage = (url: string, reader: string) =>
  `https://translate.google.com/translate?sl=auto&tl=${reader}&u=${encodeURIComponent(url)}`;

const address = (url: string) => {
  const { hostname, pathname } = new URL(url);
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {}
  return `${hostname.replace(/^www\./, '')}${path === '/' ? '' : path}`;
};

function year(date: string | undefined, reader: string): string | undefined {
  if (!date) return undefined;
  if (/^\d{4}$/.test(date)) return date;
  const time = new Date(date);
  return Number.isNaN(time.getTime()) ? undefined : time.toLocaleDateString(reader, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function ResultItem({ result, reader, readable }: { result: Result; reader: string; readable?: Readable }) {
  const t = useText();
  const lang = getLanguage(result.lang);
  const foreign = result.lang !== reader;
  const facts = [
    year(result.date, reader),
    result.country && result.country.length === 2 ? countryName(result.country, reader) : undefined,
    ...(result.facts ?? []),
  ];
  const also = [...new Map(result.alsoIn.map((item) => [item.lang, item])).values()].filter((item) => item.lang !== result.lang);
  return (
    <li className="result" data-result={result.id}>
      <div className="result-top">
        <span className="tag" title={languageName(result.lang, reader)} lang={result.lang}>
          {lang.name}
        </span>
        <span className="where" dir="ltr">
          {address(result.url)}
        </span>
      </div>
      <h3 dir="auto" lang={readable ? reader : result.lang}>
        <a href={result.url} rel="noopener noreferrer">
          {readable?.title ?? result.title}
        </a>
      </h3>
      {readable && (
        <p className="original" dir="auto" lang={result.lang}>
          {result.title}
        </p>
      )}
      {result.snippet && (
        <p className="snippet" dir="auto" lang={readable?.snippet ? reader : result.lang}>
          {readable?.snippet ?? result.snippet}
        </p>
      )}
      <p className="facts">
        <span>{sourceNames.get(result.source) ?? result.source}</span>
        {facts.filter(Boolean).map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
        {foreign && (
          <a href={translatedPage(result.url, reader)} rel="noopener noreferrer">
            {t('readTranslated', { language: languageName(reader, reader) })}
          </a>
        )}
      </p>
      {also.length > 0 && (
        <p className="also">
          {t('alsoIn')}{' '}
          {also.map((item) => (
            <a key={item.url} href={item.url} lang={item.lang} title={item.title} rel="noopener noreferrer">
              <bdi>{getLanguage(item.lang).name}</bdi>
            </a>
          ))}
        </p>
      )}
    </li>
  );
}
