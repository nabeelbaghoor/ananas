import { browserPairStatus, getLanguage, type Kind, openBrowserPair, untranslated } from '@ananas/core';
import { type MouseEvent, useEffect, useMemo, useState } from 'react';
import { LanguagePicker } from './components/LanguagePicker.tsx';
import { Passport } from './components/Passport.tsx';
import { Places } from './components/Places.tsx';
import { ResultItem } from './components/ResultItem.tsx';
import { RightNow } from './components/RightNow.tsx';
import { SearchBox } from './components/SearchBox.tsx';
import { WordWall } from './components/WordWall.tsx';
import { languageList, preferredLanguage, TextContext, translator, UI_LANGUAGES } from './i18n.ts';
import { useMeaning } from './meaning.ts';
import { CHAT_URL, REPO } from './site.ts';
import { useAddress } from './state.ts';
import { useReader } from './useReader.ts';
import { useSearch } from './useSearch.ts';

const KINDS: Kind[] = ['web', 'reference', 'news', 'apps', 'papers', 'code', 'questions', 'books'];
const EXAMPLES = ['desalination', 'freelance marketplace', 'heat pump', 'calligraphy'];
const PAGE = 25;

export function App() {
  const [address, setAddress] = useAddress();
  const [reader, setReader] = useState(preferredLanguage);
  const [kind, setKind] = useState<Kind>();
  const [only, setOnly] = useState<string>();
  const [shown, setShown] = useState(PAGE);
  const t = useMemo(() => translator(reader), [reader]);
  const meaning = useMeaning();
  const { busy, settled, from, translations, results, silent, stop, again } = useSearch(address, reader, meaning.index);

  useEffect(() => {
    document.documentElement.lang = reader;
    document.documentElement.dir = getLanguage(reader).dir;
    localStorage.setItem('ananas.reader', reader);
  }, [reader]);
  useEffect(() => {
    setKind(undefined);
    setOnly(undefined);
    setShown(PAGE);
    document.title = address.query ? `${address.query} · Ananas` : 'Ananas: search every language at once';
  }, [address.query]);

  const inKind = results.filter((result) => !kind || result.kind === kind);
  const visible = inKind.filter((result) => !only || result.lang === only || result.alsoIn.some((item) => item.lang === only));
  const page = visible.slice(0, shown);
  const { read, missingPacks, getPacks, loading } = useReader(page, reader, !busy);

  const asTyped = untranslated(translations);
  const [queryPacks, setQueryPacks] = useState<string[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `asTyped` is a new list every time, but only changes with `translations`
  useEffect(() => {
    let stale = false;
    setQueryPacks([]);
    void Promise.all(asTyped.map(async (lang) => ((await browserPairStatus(from, lang)) === 'download' ? [lang] : []))).then((found) => {
      if (!stale) setQueryPacks(found.flat());
    });
    return () => {
      stale = true;
    };
  }, [translations, from]);
  /** Both directions start inside the click, or the browser refuses the download. */
  const getAllPacks = async () => {
    await Promise.allSettled([getPacks(), ...queryPacks.map((lang) => openBrowserPair(from, lang))]);
    if (queryPacks.length > 0) again();
  };
  const go = (query: string) => setAddress({ ...address, query });
  const goHome = (event: MouseEvent) => {
    event.preventDefault();
    go('');
  };
  const home = !address.query;

  return (
    <TextContext value={t}>
      <header className={home ? 'top home' : 'top'}>
        <a className="brand" href="./" onClick={goHome}>
          <img src="./logo.svg" alt="" width="34" height="34" />
          <span>Ananas</span>
        </a>
        {home && (
          <nav className="doors">
            <a href="./" aria-current="page" onClick={goHome}>
              {t('search')}
            </a>
            <a href={CHAT_URL}>{t('chat')}</a>
          </nav>
        )}
        {!home && <SearchBox query={address.query} busy={busy} onSearch={go} onStop={stop} />}
        <label className="reader">
          <span>{t('readIn')}</span>
          <select value={reader} onChange={(event) => setReader(event.target.value)}>
            {UI_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {getLanguage(code).name}
              </option>
            ))}
          </select>
        </label>
      </header>

      {home ? (
        <main className="landing">
          <WordWall onPick={go} />
          <h1>{t('title')}</h1>
          <SearchBox query="" busy={false} onSearch={go} onStop={stop} />
          <p className="examples">
            {t('try')}{' '}
            {EXAMPLES.map((example) => (
              <button type="button" key={example} lang="en" onClick={() => go(example)}>
                {example}
              </button>
            ))}
          </p>
          <LanguagePicker selected={address.languages} reader={reader} onChange={(languages) => setAddress({ ...address, languages })} />
          <p className="intro">{t('intro')}</p>
          <RightNow reader={reader} />
        </main>
      ) : (
        <main className="answers">
          <Passport translations={translations} results={inKind} only={only} reader={reader} onOnly={setOnly} />
          <nav className="kinds">
            <button type="button" aria-pressed={!kind} onClick={() => setKind(undefined)}>
              {t('everyKind')}
            </button>
            {KINDS.map((id) => {
              const count = results.filter((result) => result.kind === id).length;
              return count > 0 ? (
                <button type="button" key={id} aria-pressed={kind === id} onClick={() => setKind(kind === id ? undefined : id)}>
                  {t(id)} <span>{count}</span>
                </button>
              ) : null;
            })}
          </nav>

          <div className="columns">
            <section className="list">
              <div className="status">
                <p role="status">
                  {!settled
                    ? t('searching', { count: address.languages.length })
                    : visible.length > 0
                      ? t('found', { count: visible.length, languages: new Set(visible.map((result) => result.lang)).size })
                      : t('nothing')}
                </p>
                <button
                  type="button"
                  className="meaning"
                  aria-pressed={meaning.state.status === 'on'}
                  disabled={meaning.state.status === 'loading'}
                  title={t('meaningWhy')}
                  onClick={() => (meaning.state.status === 'on' ? meaning.turnOff() : meaning.turnOn())}
                >
                  {meaning.state.status === 'loading'
                    ? meaning.state.percent < 100
                      ? t('meaningLoading', { percent: meaning.state.percent })
                      : t('meaningStarting')
                    : t(meaning.state.status === 'on' ? 'meaningOn' : 'meaning')}
                </button>
              </div>
              <p className="hint">
                <a href={`${CHAT_URL}#${new URLSearchParams({ q: address.query, in: address.languages.join(',') })}`}>{t('chatInstead')}</a>
              </p>
              {asTyped.length > 0 && <p className="hint">{t('untranslated', { languages: languageList(asTyped, reader) })}</p>}
              {meaning.state.status === 'off' && results.length > 0 && <p className="hint">{t('meaningWhy')}</p>}
              {meaning.state.status === 'failed' && <p className="hint">{t('meaningFailed')}</p>}
              {missingPacks.length + queryPacks.length > 0 && (
                <div className="packs">
                  <p>{t('packs')}</p>
                  <button type="button" onClick={getAllPacks} disabled={loading}>
                    {t(loading ? 'packsLoading' : 'packsButton')}
                  </button>
                </div>
              )}
              <ol className="results">
                {page.map((result) => (
                  <ResultItem key={result.id} result={result} reader={reader} readable={read(result)} />
                ))}
              </ol>
              {visible.length > shown && (
                <button type="button" className="quiet" onClick={() => setShown(shown + PAGE)}>
                  {t('more')}
                </button>
              )}
              {!busy && silent.length > 0 && <p className="hint">{t('noAnswer', { sources: silent.join(', ') })}</p>}
            </section>
            <Places translations={translations} reader={reader} only={only} />
          </div>
        </main>
      )}

      <footer>
        <p>{t('about')}</p>
        <p>
          <a href={REPO}>{t('contribute')}</a>
          <a href={`${REPO}/blob/main/STORY.md`}>{t('story')}</a>
          <a href={`${REPO}/edit/main/apps/web/src/locales/${reader}.json`}>{t('fixTranslation')}</a>
        </p>
      </footer>
    </TextContext>
  );
}
