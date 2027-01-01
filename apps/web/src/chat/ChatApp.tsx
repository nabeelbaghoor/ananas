import { ask, getLanguage, isKnownLanguage } from '@ananas/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LanguagePicker } from '../components/LanguagePicker.tsx';
import { preferredLanguage, TextContext, translator, UI_LANGUAGES } from '../i18n.ts';
import { memory } from '../memory.ts';
import { REPO, ROOT, SEARCH_URL } from '../site.ts';
import { readAddress } from '../state.ts';
import { Composer } from './Composer.tsx';
import { newId, type Turn, useChats } from './chats.ts';
import { ModelCard } from './ModelCard.tsx';
import { type LocalModel, useModel } from './model.ts';
import { TurnView } from './TurnView.tsx';
import { WhyWall } from './WhyWall.tsx';

const EXAMPLES: [lang: string, question: string][] = [
  ['en', 'Why do we dream?'],
  ['es', '¿Por qué es salado el mar?'],
  ['ja', '富士山はなぜ有名ですか？'],
  ['ur', 'چائے پاکستان میں کیسے آئی؟'],
];

export function ChatApp() {
  const [first] = useState(readAddress);
  const [reader, setReader] = useState(preferredLanguage);
  const [languages, setLanguages] = useState(first.languages);
  const [chatId, setChatId] = useState<string>();
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState(false);
  const { chats, addTurn, changeTurn, remove } = useChats();
  const { state, turnOn, model } = useModel();
  const t = useMemo(() => translator(reader), [reader]);
  /** What is being answered right now. */
  const work = useRef<{ controller: AbortController; turnId: string }>(undefined);
  /** The turn that is being worked on, or that waits for the model. */
  const [active, setActive] = useState<{ chatId: string; turn: Turn; earlier: Turn[]; wants: boolean }>();
  const end = useRef<HTMLDivElement>(null);
  const chat = chats.find((item) => item.id === chatId);

  useEffect(() => {
    document.documentElement.lang = reader;
    document.documentElement.dir = getLanguage(reader).dir;
    localStorage.setItem('ananas.reader', reader);
  }, [reader]);
  useEffect(() => localStorage.setItem('ananas.languages', languages.join(',')), [languages]);

  const run = useCallback(
    async (job: NonNullable<typeof active>, withModel: LocalModel | undefined) => {
      const controller = new AbortController();
      const { signal } = controller;
      const before = work.current;
      work.current = { controller, turnId: job.turn.id };
      before?.controller.abort();
      const change = (part: Partial<Turn>) => {
        // The same question may be running again, because the model has arrived. Then this run has nothing more to say.
        if (!signal.aborted || work.current?.turnId !== job.turn.id) changeTurn(job.chatId, job.turn.id, part);
      };
      change({
        status: 'thinking',
        written: withModel?.writer !== undefined,
        plan: undefined,
        translations: [],
        references: [],
        answer: '',
        pages: 0,
      });
      try {
        await ask(
          {
            question: job.turn.question,
            earlier: job.earlier.filter((turn) => turn.answer),
            languages,
          },
          {
            writer: withModel?.writer,
            embedder: withModel?.embedder,
            dataUrl: ROOT,
            server: import.meta.env.VITE_SERVER === 'same' ? location.origin : import.meta.env.VITE_SERVER,
            signal,
            memory,
            onEvent(event) {
              if (signal.aborted) return;
              if (event.type === 'plan') change({ plan: event.plan, status: event.plan.titles.length > 0 ? 'searching' : 'writing' });
              else if (event.type === 'translations') change({ translations: event.translations });
              else if (event.type === 'reading') change({ status: 'reading', pages: event.pages.length });
              else if (event.type === 'references')
                change({ references: event.references, status: withModel?.writer ? 'writing' : 'reading' });
              else change({ answer: event.text });
            },
          },
        );
        change({ status: 'done' });
      } catch (error) {
        if (!signal.aborted) console.error(error);
        change({ status: signal.aborted ? 'stopped' : 'failed' });
      }
    },
    [changeTurn, languages],
  );

  const send = (question: string) => {
    const id = chatId ?? newId();
    const turn: Turn = {
      id: newId(),
      question,
      status: 'thinking',
      written: false,
      languages: languages.length,
      translations: [],
      pages: 0,
      references: [],
      answer: '',
    };
    const job = { chatId: id, turn, earlier: chat?.turns ?? [], wants: model === undefined };
    addTurn(id, turn);
    setChatId(id);
    setActive(job);
    setDraft('');
    // A model that is on this device already starts in seconds, so it is worth the wait. A download is not.
    if (model || !(state.status === 'checking' || (state.status === 'loading' && !state.first))) void run(job, model);
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'end' }));
  };

  // The question that was asked before the model was there gets its answer now.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the model getting ready, or failing, starts this
  useEffect(() => {
    if (!active?.wants) return;
    if (model) {
      setActive({ ...active, wants: false });
      void run(active, model);
    } else if (['off', 'failed'].includes(state.status)) {
      const turn = chats.find((item) => item.id === active.chatId)?.turns.find((item) => item.id === active.turn.id);
      if (turn?.status === 'thinking' && work.current?.turnId !== turn.id) void run(active, undefined);
    }
  }, [model, state.status]);

  // A link from the search page brings its question along.
  const asked = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the page opens
  useEffect(() => {
    if (asked.current || !first.query) return;
    asked.current = true;
    history.replaceState(null, '', location.pathname);
    send(first.query);
  }, []);

  const stop = () => {
    work.current?.controller.abort();
    const last = chat?.turns.at(-1);
    if (chat && last) changeTurn(chat.id, last.id, { status: 'stopped' });
    setActive(undefined);
  };
  const open = (id: string | undefined) => {
    setChatId(id);
    setMenu(false);
  };
  const last = chat?.turns.at(-1);
  const busy = last !== undefined && !['done', 'failed', 'stopped'].includes(last.status);
  const starting = state.status === 'checking' || (state.status === 'loading' && !state.first) ? t('meaningStarting') : undefined;

  return (
    <TextContext value={t}>
      <div className="chat" data-menu={menu || undefined}>
        <header className="top">
          <button type="button" className="menu" aria-expanded={menu} aria-label={t('chatYours')} onClick={() => setMenu(!menu)}>
            <span />
            <span />
          </button>
          <a
            className="brand"
            href="./"
            onClick={(event) => {
              event.preventDefault();
              open(undefined);
            }}
          >
            <img src={`${ROOT}logo.svg`} alt="" width="34" height="34" />
            <span>Ananas</span>
          </a>
          <nav className="doors">
            <a href={SEARCH_URL}>{t('search')}</a>
            <a href="./" aria-current="page" onClick={(event) => event.preventDefault()}>
              {t('chat')}
            </a>
          </nav>
          <label className="reader">
            <span>{t('readIn')}</span>
            <select value={reader} onChange={(event) => setReader(event.target.value)}>
              {UI_LANGUAGES.filter(isKnownLanguage).map((code) => (
                <option key={code} value={code}>
                  {getLanguage(code).name}
                </option>
              ))}
            </select>
          </label>
        </header>

        <aside className="shelf">
          <button type="button" className="new" onClick={() => open(undefined)}>
            {t('chatNew')}
          </button>
          <nav aria-label={t('chatYours')}>
            <ul>
              {chats.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-current={item.id === chatId || undefined} onClick={() => open(item.id)}>
                    <bdi>{item.title}</bdi>
                  </button>
                  <button
                    type="button"
                    className="remove"
                    aria-label={t('chatDelete', { title: item.title })}
                    title={t('chatDelete', { title: item.title })}
                    onClick={() => {
                      if (item.id === active?.chatId) work.current?.controller.abort();
                      remove(item.id);
                      if (item.id === chatId) open(undefined);
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <p>{t('chatPrivate')}</p>
          <p>
            <a href={REPO}>{t('contribute')}</a>
          </p>
        </aside>

        <main className={chat ? 'thread' : 'thread empty'}>
          {chat ? (
            chat.turns.map((turn) => (
              <TurnView
                key={turn.id}
                turn={turn}
                reader={reader}
                offer={turn === last && <ModelCard state={state} onGet={turnOn} />}
                waiting={turn.status === 'thinking' && turn.id === active?.turn.id && active.wants ? starting : undefined}
              />
            ))
          ) : (
            <>
              <WhyWall onPick={setDraft} />
              <h1>{t('chatTitle')}</h1>
            </>
          )}
          <div className="ask" ref={end}>
            <Composer draft={draft} onDraft={setDraft} busy={busy} onSend={send} onStop={stop} />
          </div>
          {!chat && (
            <>
              <p className="examples">
                {t('try')}{' '}
                {EXAMPLES.map(([lang, question]) => (
                  <button type="button" key={lang} lang={lang} dir="auto" onClick={() => send(question)}>
                    {question}
                  </button>
                ))}
              </p>
              <LanguagePicker selected={languages} reader={reader} onChange={setLanguages} />
              <p className="intro">{t('chatIntro')}</p>
            </>
          )}
        </main>
      </div>
    </TextContext>
  );
}
