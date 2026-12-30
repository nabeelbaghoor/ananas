import { getLanguage, type Headline, type NewsIndex } from '@ananas/core';
import { useEffect, useState } from 'react';
import { countryName, useText } from '../i18n.ts';

/**
 * The newest headline in each language, from a newspaper that is really from there if we have one.
 * The BBC writes in many languages, but its Urdu page is still London looking at Pakistan.
 */
function newestPerLanguage({ headlines, outlets }: NewsIndex): Map<string, Headline> {
  const fromAbroad = (item: Headline) => item.l !== 'en' && ['GB', 'US'].includes(outlets[item.o]?.country ?? '');
  const newest = new Map<string, Headline>();
  for (const item of headlines) {
    const have = newest.get(item.l);
    if (!have || (fromAbroad(have) && !fromAbroad(item))) newest.set(item.l, item);
  }
  return new Map([...newest].sort(([, a], [, b]) => b.d - a.d));
}

/** The newest headline in each language. The front page of the world, in its own words. */
export function RightNow({ reader }: { reader: string }) {
  const t = useText();
  const [index, setIndex] = useState<NewsIndex>();
  const [all, setAll] = useState(false);

  useEffect(() => {
    let stale = false;
    fetch('./news.json')
      .then((response) => (response.ok ? response.json() : undefined))
      .then((data: NewsIndex | undefined) => !stale && setIndex(data))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, []);

  if (!index) return null;
  const newest = newestPerLanguage(index);
  const headlines = [...newest.values()].filter((item) => item.l !== reader);
  return (
    <section className="now">
      <h2>{t('rightNow')}</h2>
      <p>{t('rightNowWhy', { count: newest.size })}</p>
      <ul>
        {(all ? headlines : headlines.slice(0, 9)).map((item) => {
          const outlet = index.outlets[item.o];
          return (
            <li key={item.u}>
              <span className="tag" lang={item.l}>
                {getLanguage(item.l).name}
              </span>
              <a href={item.u} lang={item.l} dir="auto" rel="noopener noreferrer">
                {item.t}
              </a>
              <span className="facts">
                <span>{outlet?.name}</span>
                {outlet && <span>{countryName(outlet.country, reader)}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {!all && headlines.length > 9 && (
        <button type="button" className="quiet" onClick={() => setAll(true)}>
          {t('more')}
        </button>
      )}
    </section>
  );
}
