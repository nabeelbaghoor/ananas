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

  it.each([
    // The first two came up in one real search and were labelled Polish and Romanian.
    ['Update on looking for a cheap escooter that can go 10+ miles! Hi everyone! Few months ago I asked about finding a good one', 'en'],
    ["Electric Scooter Falls: The 2023-2024 Experience in the Clinical Emergency Children's Hospital in Galați.", 'en'],
    ['Der Präsident von Polen, Wałęsa, ist mit dem Zug nach Łódź gefahren', 'de'],
  ])('is not fooled by a foreign name in %s', (text, lang) => {
    for (const hint of ['en', 'de', 'ko', 'es']) expect(detectLanguage(text, hint)).toBe(lang);
  });

  it.each([
    ['Personen skal ha falt fire meter og ble kjørt til sykehus', 'no'],
    ['Han blev kørt på hospitalet efter ulykken', 'da'],
    ['Myös hallitus on sitä mieltä, että laki ei ole valmis', 'fi'],
    ['A kormány szerint nem is volt más megoldás', 'hu'],
    ['El govern de Catalunya no ha dit res dels pressupostos amb els sindicats', 'ca'],
    // Every common word in these is also Catalan or Portuguese.
    ['La naturaleza del capitalismo', 'es'],
    ['El doloroso testimonio de la esposa del arquero, la única sobreviviente de la familia', 'es'],
    ['Pemerintah akan membuka jalan itu untuk warga', 'id'],
    ['Правителството обяви нов бюджет за България', 'bg'],
    ['българска', 'bg'],
    ['объект', 'ru'],
    ['łódź', 'pl'],
  ])('reads %s as %s without a hint', (text, lang) => {
    expect(detectLanguage(text)).toBe(lang);
  });

  it.each([
    ['Warum träumen wir', 'de'],
    ['Wann pflanzt man Tomaten', 'de'],
    ['Pourquoi rêvons-nous ? Que disent nos rêves ?', 'fr'],
    ['Quand planter les tomates', 'fr'],
    ['Perché sogniamo', 'it'],
    ['Neden rüya görürüz', 'tr'],
    ['Mengapa kita bermimpi', 'id'],
    ['Dlaczego śnimy', 'pl'],
    ['Miksi näemme unia', 'fi'],
    ['why do we dream', 'en'],
    ['iron man', 'en'],
    ['kim kardashian', 'en'],
    ['when harry met sally', 'en'],
  ])('reads the short question %s as %s', (text, lang) => {
    expect(detectLanguage(text)).toBe(lang);
  });

  it('sees English in a list that should be German', () => {
    expect(detectLanguage('The intensive care diary-a communication tool', 'de')).toBe('en');
  });

  it('does not learn a language from a web address', () => {
    expect(detectLanguage('Ask HN: what is this? https://example.com/como-que-para-uma')).toBe('en');
  });
});
