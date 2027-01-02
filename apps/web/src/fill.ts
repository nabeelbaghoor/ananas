const PLURAL = /\{(\w+), plural,((?: \w+ \{[^{}]*\})+)\}/g;
const FORM = /(\w+) \{([^{}]*)\}/g;

const rules = new Map<string, Intl.PluralRules>();
function formOf(count: number, lang: string): string {
  const known = rules.get(lang) ?? new Intl.PluralRules(lang);
  rules.set(lang, known);
  return known.select(count);
}

/** "one {# result} other {# results}" as a list of forms. */
export const formsIn = (text: string): Map<string, string> =>
  new Map([...text.matchAll(FORM)].map(([, form = '', words = '']) => [form, words]));

/**
 * Puts the values into a text. `{name}` is replaced as it is. A number can choose its words, because
 * English has two forms and Arabic has six: `{count, plural, one {# result} other {# results}}`.
 * That is the part of the ICU message format that translation tools know too.
 */
export function fill(text: string, values: Record<string, string | number>, lang: string): string {
  return text
    .replace(PLURAL, (whole, name: string, list: string) => {
      if (!(name in values)) return whole;
      const forms = formsIn(list);
      const words = forms.get(formOf(Number(values[name]), lang)) ?? forms.get('other') ?? '#';
      return words.replaceAll('#', String(values[name]));
    })
    .replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}
