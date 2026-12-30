import { expect, it } from 'vitest';
import { labels, languages, questions } from './clinic';
import words from '../../../apps/web/src/pages/one/words.json';
import { spokenDigits } from '../../../apps/web/src/pages/one/numbers';
it('covers every kiosk label, question, option and error in the selected script', () => {
  const ui =
    'language card code scan name year gender male female private mobile id last keep consent confirm review change next back repeat help assistance ticket gm ahead wait print finish alert rules multi touch browser said retry listen warning duplicate invalid error manual demo brand badge Bhashini correct clear erase badYear badName unclear noVoice'.split(
      ' ',
    );
  const keys = new Set([
    ...ui,
    'unknown',
    'yes',
    'no',
    'none',
    ...Object.keys(words),
    'welcome','hospital','intro','start','yes','no','none','unknown',
    'fever','cough','chest','breath','stomach','head','injury','other',
    'hard','face','arm','speech','heavy','faint',
    ...Object.keys(labels),
    ...questions.flatMap((q) => [q.id, ...(q.options ?? [])]),
  ]);
  const scripts = [
    /[A-Za-z]/,
    /\p{Script=Tamil}/u,
    /\p{Script=Malayalam}/u,
    /\p{Script=Devanagari}/u,
  ];
  const all: Record<string, string[]> = { ...words, ...labels };
  for (const key of keys) {
    expect(all[key], key).toHaveLength(4);
    languages.forEach((lang, i) => {
      const value = all[key]![i]!;
      expect(value, `${key} in ${lang}`).toMatch(scripts[i]!);
      if (i) expect(value, key).not.toMatch(/[a-z]/i);
    });
  }
});
it('normalizes native digits, dictated digits and whole years without extracting guesses', () => {
  for (const [i, text] of [
    'nineteen ninety five',
    'ஆயிரத்து தொள்ளாயிரத்து தொண்ணூற்று ஐந்து',
    'ആയിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റി അഞ്ച്',
    'उन्नीस सौ पचानवे',
  ].entries())
    expect(spokenDigits(text, languages[i]!)).toBe('1995');
  for (const [i, text] of [
    'two thousand and four',
    'இரண்டாயிரத்து நான்கு',
    'രണ്ടായിരത്തി നാല്',
    'दो हज़ार चार',
  ].entries())
    expect(spokenDigits(text, languages[i]!)).toBe('2004');
  for (const [i, text] of [
    'zero one two three',
    '௦௧௨௩',
    'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന്',
    '०१२३',
  ].entries())
    expect(spokenDigits(text, languages[i]!)).toBe('0123');
  expect(spokenDigits('maybe nineteen ninety five', 'en')).not.toMatch(/^\d+$/);
});
