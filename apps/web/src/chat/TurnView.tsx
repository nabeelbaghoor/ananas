import { getLanguage, host, usedReferences } from '@ananas/core';
import { type ReactNode, useState } from 'react';
import { translatedPage } from '../components/ResultItem.tsx';
import { languageName, useText } from '../i18n.ts';
import { SEARCH_URL } from '../site.ts';
import { useReader } from '../useReader.ts';
import { AnswerText } from './AnswerText.tsx';
import { isOver, type Turn } from './chats.ts';

interface Props {
  turn: Turn;
  reader: string;
  /** Shown while the question waits for the model to start. */
  waiting?: string;
  /** The offer to get the model, or how far the download is. */
  offer?: ReactNode;
}

/** One question with everything that came of it. */
export function TurnView({ turn, reader, waiting, offer }: Props) {
  const t = useText();
  const [copied, setCopied] = useState(false);
  const { references, status, answer } = turn;
  // Where nobody knew a translation, the question went out as it was. Showing that again and again says nothing.
  const translations = turn.translations.filter((item) => item.via !== 'original' || item.confidence === 1);
  const numbered = references.map((reference, i) => ({ ...reference, number: i + 1 }));
  const used = usedReferences(answer);
  const over = isOver(turn);
  const inAnswer = new Set((used.length > 0 ? used.map((number) => numbered[number - 1]) : numbered).map((item) => item?.result.lang));
  const progress =
    waiting ??
    {
      thinking: t('chatThinking'),
      searching: t('searching', { count: turn.languages }),
      reading: t('chatReading', { count: turn.pages }),
      writing: t('chatWriting'),
    }[status as string];

  // Without a written answer the passages are the answer, so the ones people can read go first.
  const passages = turn.written ? [] : numbered.toSorted((a, b) => Number(b.result.lang === reader) - Number(a.result.lang === reader));
  const { read } = useReader(
    passages.map(({ result, text }) => ({ ...result, snippet: text })),
    reader,
  );

  const copy = async () => {
    const list = used.map((number) => `[${number}] ${references[number - 1]?.result.url}`);
    await navigator.clipboard.writeText([answer, ...list].join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <article className="turn" aria-busy={!over}>
      <h2 dir="auto">{turn.question}</h2>
      {translations.length > 0 && (
        <ul className="asked">
          {translations.map(({ lang, text }) => (
            <li key={`${lang}-${text}`} className={over && inAnswer.has(lang) ? 'odd' : undefined}>
              <a
                href={`${SEARCH_URL}#${new URLSearchParams({ q: text, in: lang })}`}
                target="_blank"
                rel="noreferrer"
                lang={lang}
                dir="auto"
                title={languageName(lang, reader)}
              >
                {text}
              </a>
            </li>
          ))}
        </ul>
      )}
      {!over && (
        <p className="progress" role="status">
          {progress}
        </p>
      )}
      {answer && <AnswerText text={answer} references={references} />}
      {offer}
      {status === 'failed' && <p className="hint">{t('chatFailed')}</p>}

      {passages.length > 0 && (
        <section className="passages">
          <h3>{t('chatPassages')}</h3>
          {passages.map(({ result, text, number }) => {
            const readable = read({ ...result, snippet: text });
            return (
              <figure key={number}>
                <blockquote cite={result.url} lang={readable?.snippet ? reader : result.lang} dir="auto">
                  {readable?.snippet ?? text}
                </blockquote>
                <figcaption>
                  <a href={result.url} target="_blank" rel="noreferrer" lang={readable ? reader : result.lang}>
                    <bdi>{readable?.title ?? result.title}</bdi>
                  </a>
                  <span className="tag" lang={result.lang}>
                    {getLanguage(result.lang).name}
                  </span>
                  <span>{host(result.url)}</span>
                  {result.lang !== reader && !readable && (
                    <a href={translatedPage(result.url, reader)} target="_blank" rel="noreferrer">
                      {t('readTranslated', { language: languageName(reader, reader) })}
                    </a>
                  )}
                </figcaption>
              </figure>
            );
          })}
        </section>
      )}
      {over && status === 'done' && !turn.written && passages.length === 0 && <p className="hint">{t('nothing')}</p>}

      {turn.written && numbered.length > 0 && over && (
        <details className="sources" open>
          <summary>
            {t('chatSources', { count: numbered.length, languages: new Set(numbered.map((item) => item.result.lang)).size })}
          </summary>
          <ol>
            {numbered.map(({ result, number }) => (
              <li key={number} className={used.includes(number) ? undefined : 'unused'}>
                <span className="number">{number}</span>
                <a href={result.url} target="_blank" rel="noreferrer" lang={result.lang}>
                  <bdi>{result.title}</bdi>
                </a>
                <span className="from">
                  <bdi lang={result.lang}>{getLanguage(result.lang).name}</bdi> · {host(result.url)}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
      {over && answer && (
        <p className="after">
          <button type="button" onClick={copy}>
            {t(copied ? 'chatCopied' : 'chatCopy')}
          </button>
          <span>{t('chatMistakes')}</span>
        </p>
      )}
    </article>
  );
}
