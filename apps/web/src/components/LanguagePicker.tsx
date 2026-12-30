import { LANGUAGES } from '@ananas/core';
import { useState } from 'react';
import { languageName, useText } from '../i18n.ts';

interface Props {
  selected: string[];
  reader: string;
  onChange: (languages: string[]) => void;
}

const MOST = 15;

/** Which languages to search. More languages means more requests, so there is a limit. */
export function LanguagePicker({ selected, reader, onChange }: Props) {
  const t = useText();
  const [open, setOpen] = useState(false);
  const toggle = (code: string) => {
    const next = selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code];
    if (next.length > 0 && next.length <= MOST) onChange(next);
  };
  const shown = LANGUAGES.filter((lang) => open || selected.includes(lang.code));
  return (
    <fieldset className="picker">
      <legend>{t('searchIn')}</legend>
      {shown.map((lang) => {
        const on = selected.includes(lang.code);
        return (
          <button
            type="button"
            key={lang.code}
            className="pick"
            aria-pressed={on}
            disabled={!on && selected.length >= MOST}
            title={languageName(lang.code, reader)}
            onClick={() => toggle(lang.code)}
          >
            <bdi lang={lang.code}>{lang.name}</bdi>
          </button>
        );
      })}
      <button type="button" className="pick more" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={t('more')}>
        {open ? '−' : '+'}
      </button>
    </fieldset>
  );
}
