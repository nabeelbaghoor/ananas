import type { LangCode } from './types.ts';

export interface Language {
  code: LangCode;
  /** The name in the language itself. This is what people see. */
  name: string;
  english: string;
  dir: 'ltr' | 'rtl';
  /** ISO 15924 script code. Used to detect the language of a query. */
  script: string;
  /** Countries whose app store is searched for this language. */
  stores: string[];
}

const l = (code: string, name: string, english: string, script: string, stores: string[] = [], dir: 'ltr' | 'rtl' = 'ltr'): Language => ({
  code,
  name,
  english,
  script,
  stores,
  dir,
});

/**
 * Adding a language is one line here plus a UI file in apps/web/src/locales (optional).
 * Order matters only as a tie breaker: earlier languages are offered first.
 */
export const LANGUAGES: readonly Language[] = [
  l('en', 'English', 'English', 'Latn', ['us', 'gb']),
  l('zh', '中文', 'Chinese', 'Hans', ['cn']),
  l('hi', 'हिन्दी', 'Hindi', 'Deva', ['in']),
  l('es', 'Español', 'Spanish', 'Latn', ['mx', 'es']),
  l('ar', 'العربية', 'Arabic', 'Arab', ['sa', 'eg'], 'rtl'),
  l('fr', 'Français', 'French', 'Latn', ['fr']),
  l('bn', 'বাংলা', 'Bengali', 'Beng'),
  l('pt', 'Português', 'Portuguese', 'Latn', ['br', 'pt']),
  l('ru', 'Русский', 'Russian', 'Cyrl', ['ru']),
  l('ur', 'اردو', 'Urdu', 'Arab', ['pk'], 'rtl'),
  l('id', 'Bahasa Indonesia', 'Indonesian', 'Latn', ['id']),
  l('de', 'Deutsch', 'German', 'Latn', ['de']),
  l('ja', '日本語', 'Japanese', 'Jpan', ['jp']),
  l('ko', '한국어', 'Korean', 'Kore', ['kr']),
  l('tr', 'Türkçe', 'Turkish', 'Latn', ['tr']),
  l('fa', 'فارسی', 'Persian', 'Arab', [], 'rtl'),
  l('vi', 'Tiếng Việt', 'Vietnamese', 'Latn', ['vn']),
  l('it', 'Italiano', 'Italian', 'Latn', ['it']),
  l('pl', 'Polski', 'Polish', 'Latn', ['pl']),
  l('uk', 'Українська', 'Ukrainian', 'Cyrl', ['ua']),
  l('th', 'ไทย', 'Thai', 'Thai', ['th']),
  l('ta', 'தமிழ்', 'Tamil', 'Taml'),
  l('te', 'తెలుగు', 'Telugu', 'Telu'),
  l('mr', 'मराठी', 'Marathi', 'Deva'),
  l('sw', 'Kiswahili', 'Swahili', 'Latn', ['ke', 'tz']),
  l('ms', 'Bahasa Melayu', 'Malay', 'Latn', ['my']),
  l('nl', 'Nederlands', 'Dutch', 'Latn', ['nl']),
  l('ro', 'Română', 'Romanian', 'Latn', ['ro']),
  l('el', 'Ελληνικά', 'Greek', 'Grek', ['gr']),
  l('cs', 'Čeština', 'Czech', 'Latn', ['cz']),
  l('hu', 'Magyar', 'Hungarian', 'Latn', ['hu']),
  l('sv', 'Svenska', 'Swedish', 'Latn', ['se']),
  l('he', 'עברית', 'Hebrew', 'Hebr', ['il'], 'rtl'),
  l('da', 'Dansk', 'Danish', 'Latn', ['dk']),
  l('fi', 'Suomi', 'Finnish', 'Latn', ['fi']),
  l('no', 'Norsk', 'Norwegian', 'Latn', ['no']),
  l('bg', 'Български', 'Bulgarian', 'Cyrl', ['bg']),
  l('sr', 'Српски', 'Serbian', 'Cyrl', ['rs']),
  l('ca', 'Català', 'Catalan', 'Latn'),
  l('az', 'Azərbaycanca', 'Azerbaijani', 'Latn', ['az']),
];

const BY_CODE = new Map(LANGUAGES.map((lang) => [lang.code, lang]));

/** Languages searched when the person has not picked any. */
export const DEFAULT_LANGUAGES: readonly LangCode[] = ['en', 'zh', 'es', 'ar', 'ru', 'hi', 'ja', 'ko', 'fr', 'de'];

export function getLanguage(code: LangCode): Language {
  return BY_CODE.get(code) ?? l(code, code, code, 'Latn');
}

export function isKnownLanguage(code: LangCode): boolean {
  return BY_CODE.has(code);
}

/** "pt-BR" and "PT" both become "pt". */
export function normalizeCode(tag: string): LangCode {
  const base = tag.toLowerCase().split(/[-_]/)[0] ?? '';
  return base === 'nb' || base === 'nn' ? 'no' : base === 'iw' ? 'he' : base === 'in' ? 'id' : base;
}
