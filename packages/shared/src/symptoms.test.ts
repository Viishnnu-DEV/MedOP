import { expect, it, describe } from 'vitest';
import { languages, type Lang } from './clinic';
import { analyzeSpeech, detectEmergency } from './symptoms';

const cases: Record<
  Lang,
  {
    feverNoDuration: string;
    chestPain: string;
    noChestPain: string;
    breathing: string;
    unclear: string;
    uncertainChest: string;
  }
> = {
  en: {
    feverNoDuration: 'I have fever and chills',
    chestPain: 'I have chest pain since morning',
    noChestPain: 'I have fever, no chest pain',
    breathing: 'I have breathing difficulty',
    unclear: 'hmm hello ok maybe',
    uncertainChest: 'maybe chest pain',
  },
  ta: {
    feverNoDuration: 'எனக்கு காய்ச்சல் உள்ளது',
    chestPain: 'எனக்கு நெஞ்சு வலி உள்ளது',
    noChestPain: 'காய்ச்சல் உள்ளது, நெஞ்சு வலி இல்லை',
    breathing: 'மூச்சுத் திணறல் உள்ளது',
    unclear: 'ஹலோ சரி பார்க்கலாம்',
    uncertainChest: 'ஒருவேளை நெஞ்சு வலி',
  },
  ml: {
    feverNoDuration: 'എനിക്ക് പനിയുണ്ട്',
    chestPain: 'എനിക്ക് നെഞ്ചുവേദന ഉണ്ട്',
    noChestPain: 'പനി ഉണ്ട്, നെഞ്ചുവേദന ഇല്ല',
    breathing: 'ശ്വാസതടസ്സം ഉണ്ട്',
    unclear: 'ഹലോ ശരി നോക്കാം',
    uncertainChest: 'ഒരുപക്ഷേ നെഞ്ചുവേദന',
  },
  hi: {
    feverNoDuration: 'मुझे बुखार है',
    chestPain: 'मुझे सीने में दर्द है',
    noChestPain: 'बुखार है, सीने में दर्द नहीं है',
    breathing: 'साँस लेने में परेशानी है',
    unclear: 'हैलो ठीक है देखते हैं',
    uncertainChest: 'शायद सीने में दर्द',
  },
};

describe('fixed symptom rules and emergency detection', () => {
  for (const lang of languages) {
    const c = cases[lang];
    it(`handles ${lang} fever without duration`, () => {
      const r = analyzeSpeech(c.feverNoDuration, lang);
      expect(r.extracted.problem).toContain('fever');
      expect(r.extracted.days).toBeUndefined();
      expect(r.missing).toContain('days');
      expect(r.emergency.status).toBe('none');
    });
    it(`alerts on ${lang} chest pain`, () => {
      const r = detectEmergency(c.chestPain, lang);
      expect(r.status).toBe('alert');
      expect(r.matches.some((m) => m.category === 'chest')).toBe(true);
      expect(r.triggerWords.length).toBeGreaterThan(0);
    });
    it(`ignores negated ${lang} "no chest pain"`, () => {
      const r = detectEmergency(c.noChestPain, lang);
      expect(r.status).toBe('none');
      expect(r.matches).toHaveLength(0);
    });
    it(`alerts on ${lang} breathing difficulty`, () => {
      const r = detectEmergency(c.breathing, lang);
      expect(r.status).toBe('alert');
      expect(r.matches.some((m) => m.category === 'breath')).toBe(true);
    });
    it(`marks ${lang} unclear sentence without guessing`, () => {
      const r = analyzeSpeech(c.unclear, lang);
      expect(r.unclear).toBe(true);
      expect(r.extracted.problem).toBeUndefined();
      expect(r.extracted.days).toBeUndefined();
      expect(r.emergency.status).toBe('none');
    });
    it(`flags ${lang} uncertain emergency for yes/no check`, () => {
      const r = detectEmergency(c.uncertainChest, lang);
      expect(r.status).toBe('unclear');
    });
  }

  it('extracts duration, medicines, allergies and illnesses when spoken', () => {
    const r = analyzeSpeech(
      'I have severe fever for 3 days, taking paracetamol, allergic to penicillin, I have diabetes',
      'en',
    );
    expect(r.extracted.problem).toContain('fever');
    expect(r.extracted.severity).toBe('severe');
    expect(r.extracted.days).toBe('3');
    expect(r.extracted.medicines).toContain('paracetamol');
    expect(r.extracted.allergies).toContain('penicillin');
    expect(r.extracted.illnesses).toContain('diabetes');
    expect(r.missing).toHaveLength(0);
  });
});
