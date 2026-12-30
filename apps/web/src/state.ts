import { DEFAULT_LANGUAGES, isKnownLanguage } from '@ananas/core';
import { useEffect, useState } from 'react';

export interface Address {
  query: string;
  languages: string[];
}

/**
 * The search lives after the # in the address, so it can be shared and bookmarked.
 * Browsers never send that part to a server, which keeps searches private.
 */
export function readAddress(): Address {
  const params = new URLSearchParams(location.hash.slice(1));
  const languages = (params.get('in') ?? '').split(',').filter(isKnownLanguage);
  return { query: params.get('q')?.trim() ?? '', languages: languages.length > 0 ? languages : savedLanguages() };
}

export function writeAddress({ query, languages }: Address): void {
  localStorage.setItem('ananas.languages', languages.join(','));
  const hash = query ? `#${new URLSearchParams({ q: query, in: languages.join(',') })}` : '';
  if (hash !== location.hash) history.pushState(null, '', hash || location.pathname);
}

function savedLanguages(): string[] {
  const saved = (localStorage.getItem('ananas.languages') ?? '').split(',').filter(isKnownLanguage);
  return saved.length > 0 ? saved : [...DEFAULT_LANGUAGES];
}

export function useAddress(): [Address, (next: Address) => void] {
  const [address, setAddress] = useState(readAddress);
  useEffect(() => {
    const update = () => setAddress(readAddress());
    addEventListener('popstate', update);
    addEventListener('hashchange', update);
    return () => {
      removeEventListener('popstate', update);
      removeEventListener('hashchange', update);
    };
  }, []);
  return [
    address,
    (next) => {
      writeAddress(next);
      setAddress(next);
    },
  ];
}
