import { getLanguage, normalizeCode } from '@ananas/core';
import { createContext, useContext } from 'react';
import { fill } from './fill.ts';
import en from './locales/en.json';

export type TextKey = keyof typeof en;
type Texts = Partial<Record<TextKey, string>>;

/** Every file in ./locales becomes an interface language. Missing texts fall back to English. */
const files = import.meta.glob<Texts>('./locales/*.json', { eager: true, import: 'default' });
const texts = new Map(Object.entries(files).map(([path, value]) => [path.replace(/^.*\/|\.json$/g, ''), value]));

export const UI_LANGUAGES = [...texts.keys()].sort((a, b) => getLanguage(a).name.localeCompare(getLanguage(b).name));

export function preferredLanguage(): string {
  const saved = localStorage.getItem('ananas.reader');
  const wanted = [saved, ...navigator.languages].filter((tag) => tag !== null).map(normalizeCode);
  return wanted.find((code) => texts.has(code)) ?? 'en';
}

export type Translate = (key: TextKey, values?: Record<string, string | number>) => string;

export function translator(lang: string): Translate {
  const own = texts.get(lang) ?? {};
  return (key, values = {}) => {
    const text = own[key];
    // A text that is still missing is in English, and counts like English.
    return text === undefined ? fill(en[key], values, 'en') : fill(text, values, lang);
  };
}

export const TextContext = createContext<Translate>(translator('en'));
export const useText = () => useContext(TextContext);

const names = new Map<string, Intl.DisplayNames>();

/** "Korean" for an English reader, "کوریائی" for an Urdu reader. */
export function languageName(code: string, reader: string): string {
  try {
    if (!names.has(reader)) names.set(reader, new Intl.DisplayNames([reader], { type: 'language' }));
    return names.get(reader)?.of(code) ?? getLanguage(code).english;
  } catch {
    return getLanguage(code).english;
  }
}

/** "Korean, Urdu and Hindi", the way the reader's language joins a list. */
export const languageList = (codes: string[], reader: string): string =>
  new Intl.ListFormat(reader, { type: 'conjunction' }).format(codes.map((code) => languageName(code, reader)));

const regions = new Map<string, Intl.DisplayNames>();
export function countryName(code: string, reader: string): string {
  try {
    if (!regions.has(reader)) regions.set(reader, new Intl.DisplayNames([reader], { type: 'region' }));
    return regions.get(reader)?.of(code) ?? code;
  } catch {
    return code;
  }
}
