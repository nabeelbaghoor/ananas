import { type KeyboardEvent, useEffect, useRef } from 'react';
import { useText } from '../i18n.ts';

interface Props {
  draft: string;
  onDraft: (draft: string) => void;
  busy: boolean;
  onSend: (question: string) => void;
  onStop: () => void;
}

const LONGEST = 2000;

export function Composer({ draft, onDraft, busy, onSend, onStop }: Props) {
  const t = useText();
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Opening the keyboard of a phone before anybody asked for it hides the page.
    if (matchMedia('(pointer: fine)').matches) input.current?.focus();
  }, []);
  // A word from the wall was pressed: go on writing behind it.
  useEffect(() => {
    if (draft && document.activeElement !== input.current) {
      input.current?.focus();
      input.current?.setSelectionRange(draft.length, draft.length);
    }
  }, [draft]);

  const send = () => {
    if (draft.trim() && !busy) onSend(draft.trim());
  };
  const onKey = (event: KeyboardEvent) => {
    // While somebody picks a Chinese or Japanese word, Enter belongs to the keyboard and not to us.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <form
      className="box composer"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <textarea
        ref={input}
        rows={1}
        dir="auto"
        value={draft}
        maxLength={LONGEST}
        onChange={(event) => onDraft(event.target.value)}
        onKeyDown={onKey}
        placeholder={t('chatPlaceholder')}
        aria-label={t('chatPlaceholder')}
        enterKeyHint="send"
      />
      {busy ? (
        <button type="button" className="stop" onClick={onStop}>
          {t('stop')}
        </button>
      ) : (
        <button type="submit">{t('chatAsk')}</button>
      )}
    </form>
  );
}
