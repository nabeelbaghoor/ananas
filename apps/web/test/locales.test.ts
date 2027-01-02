import fs from 'node:fs';
import { isKnownLanguage } from '@ananas/core';
import { describe, expect, it } from 'vitest';
import { fill, formsIn } from '../src/fill.ts';

const folder = new URL('../src/locales/', import.meta.url);
const read = (file: string): Record<string, string> => JSON.parse(fs.readFileSync(new URL(file, folder), 'utf8'));
const english = read('en.json');
const slots = (text = '') => [...text.matchAll(/\{(\w+)(?:\}|, plural,)/g)].map(([, name]) => name).sort();
const plurals = (text: string) => text.match(/\{\w+, plural,(?: \w+ \{[^{}]*\})+\}/g) ?? [];

describe('interface languages', () => {
  it.each(fs.readdirSync(folder))('%s is complete', (file) => {
    const texts = read(file);
    expect(isKnownLanguage(file.replace('.json', ''))).toBe(true);
    expect(Object.keys(texts).sort()).toEqual(Object.keys(english).sort());
    for (const key of Object.keys(english)) expect(slots(texts[key]), key).toEqual(slots(english[key]));
  });

  it.each(fs.readdirSync(folder))('%s has every plural form that its language needs', (file) => {
    const lang = file.replace('.json', '');
    const rules = new Intl.PluralRules(lang);
    const needed = new Set(Array.from({ length: 200 }, (_, count) => rules.select(count)));
    for (const [key, text] of Object.entries(read(file))) {
      expect(text.split(', plural,').length - 1, key).toBe(plurals(text).length);
      for (const plural of plurals(text)) expect([...formsIn(plural).keys()], key).toEqual(expect.arrayContaining([...needed, 'other']));
    }
  });
});

describe('fill', () => {
  const found = (lang: string, count: number, languages: number) => fill(read(`${lang}.json`).found ?? '', { count, languages }, lang);

  it('counts the way each language does', () => {
    expect(found('en', 1, 1)).toBe('1 result in 1 language');
    expect(found('en', 12, 3)).toBe('12 results in 3 languages');
    expect(found('fr', 1, 1)).toBe('1 résultat dans 1 langue');
    expect(found('ru', 1, 1)).toBe('1 результат на 1 языке');
    expect(found('ru', 23, 5)).toBe('23 результата на 5 языках');
    expect(found('ru', 111, 21)).toBe('111 результатов на 21 языке');
    expect(found('ar', 1, 2)).toBe('نتيجة واحدة في لغتين');
    expect(found('ar', 40, 10)).toBe('40 نتيجة في 10 لغات');
    expect(found('ja', 1, 1)).toBe('1言語で1件');
  });

  it('leaves what it has no value for', () => {
    expect(fill('{a} {b, plural, one {# x} other {# y}}', { a: 'A' }, 'en')).toBe('A {b, plural, one {# x} other {# y}}');
  });
});
