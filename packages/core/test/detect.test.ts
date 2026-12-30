import { describe, expect, it } from 'vitest';
import { detectLanguage } from '../src/index.ts';

describe('detectLanguage', () => {
  it.each([
    ['desalination', 'en'],
    ['프리랜서 마켓', 'ko'],
    ['海水の淡水化', 'ja'],
    ['海水淡化', 'zh'],
    ['опреснение воды', 'ru'],
    ['опріснення води', 'uk'],
    ['زلزلہ', 'ur'],
    ['تحلية المياه', 'ar'],
    ['آب شیرین‌کن چیست', 'fa'],
    ['विलवणीकरण', 'hi'],
    ['απαλάτωση', 'el'],
    ['התפלת מים', 'he'],
    ['การกลั่นน้ำทะเล', 'th'],
    ['cómo se hace la desalinización', 'es'],
    ['khử muối nước biển', 'vi'],
    ['deniz suyu arıtma nasıl yapılır', 'tr'],
  ])('reads %s as %s', (text, lang) => {
    expect(detectLanguage(text)).toBe(lang);
  });

  it('knows Arabic that was typed on a Persian keyboard', () => {
    expect(detectLanguage('الآثار المترتبة علی الزلازل فی مدینة الموصل', 'ar')).toBe('ar');
  });

  it('uses the hint when the letters do not settle it', () => {
    expect(detectLanguage('地震', 'ja')).toBe('ja');
    expect(detectLanguage('地震')).toBe('zh');
    expect(detectLanguage('Berlin', 'de')).toBe('de');
    expect(detectLanguage('12345', 'fr')).toBe('fr');
  });

  it('does not learn a language from a web address', () => {
    expect(detectLanguage('Ask HN: what is this? https://example.com/como-que-para-uma')).toBe('en');
  });
});
