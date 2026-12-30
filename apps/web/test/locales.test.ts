import fs from 'node:fs';
import { isKnownLanguage } from '@ananas/core';
import { describe, expect, it } from 'vitest';

const folder = new URL('../src/locales/', import.meta.url);
const read = (file: string): Record<string, string> => JSON.parse(fs.readFileSync(new URL(file, folder), 'utf8'));
const english = read('en.json');
const slots = (text = '') => (text.match(/\{\w+\}/g) ?? []).sort();

describe('interface languages', () => {
  it.each(fs.readdirSync(folder))('%s is complete', (file) => {
    const texts = read(file);
    expect(isKnownLanguage(file.replace('.json', ''))).toBe(true);
    expect(Object.keys(texts).sort()).toEqual(Object.keys(english).sort());
    for (const key of Object.keys(english)) expect(slots(texts[key]), key).toEqual(slots(english[key]));
  });
});
