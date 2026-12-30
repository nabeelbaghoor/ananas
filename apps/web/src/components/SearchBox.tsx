import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useText } from '../i18n.ts';

interface Props {
  query: string;
  busy: boolean;
  onSearch: (query: string) => void;
  onStop: () => void;
}

export function SearchBox({ query, busy, onSearch, onStop }: Props) {
  const t = useText();
  const [draft, setDraft] = useState(query);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => setDraft(query), [query]);
  useEffect(() => {
    if (!query) input.current?.focus();
  }, [query]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim()) onSearch(draft.trim());
    input.current?.blur();
  };

  return (
    <search>
      <form className="box" onSubmit={submit}>
        <input
          ref={input}
          type="search"
          dir="auto"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('placeholder')}
          aria-label={t('placeholder')}
          autoComplete="off"
          enterKeyHint="search"
        />
        {busy ? (
          <button type="button" className="stop" onClick={onStop}>
            {t('stop')}
          </button>
        ) : (
          <button type="submit">{t('search')}</button>
        )}
      </form>
    </search>
  );
}
