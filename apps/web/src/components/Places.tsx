import type { Translation } from '@ananas/core';
import places from '../../../../data/places.json';
import { countryName, type TextKey, useText } from '../i18n.ts';

const KINDS: { id: string; label: TextKey }[] = [
  { id: 'web', label: 'web' },
  { id: 'freelance', label: 'freelance' },
  { id: 'questions', label: 'questions' },
  { id: 'developers', label: 'developers' },
  { id: 'apps', label: 'apps' },
  { id: 'papers', label: 'papers' },
  { id: 'video', label: 'video' },
];

/** Links into the sites people in each country really use, with the query already translated. */
export function Places({ translations, reader, only }: { translations: Translation[]; reader: string; only: string | undefined }) {
  const t = useText();
  const words = new Map(translations.map((item) => [item.lang, item.text]));
  const usable = places.filter((place) => words.has(place.language) && place.language !== reader && (!only || place.language === only));
  if (usable.length === 0) return null;
  return (
    <aside className="places">
      <h2>{t('places')}</h2>
      <p>{t('placesWhy')}</p>
      {KINDS.map(({ id, label }) => {
        const list = usable.filter((place) => place.kind === id);
        if (list.length === 0) return null;
        return (
          <section key={id}>
            <h3>{t(label)}</h3>
            <ul>
              {list.map((place) => (
                <li key={place.name}>
                  <a
                    href={place.search.replace('{q}', encodeURIComponent(words.get(place.language) ?? ''))}
                    title={place.about}
                    rel="noopener noreferrer"
                  >
                    {place.name}
                  </a>
                  <span>{countryName(place.country, reader)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </aside>
  );
}
