import { test, expect, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { languages, label, type Lang } from '@medichain/shared';
import words from '../src/pages/one/words.json';

const returning = process.env.CARD_PHASE === 'return';
const names = ['Demo Mira', 'மாதிரி மீரா', 'മാതൃക മീര', 'नमूना मीरा'];
const years = [
  'nineteen ninety five',
  'ஆயிரத்து தொள்ளாயிரத்து தொண்ணூற்று ஐந்து',
  'ആയിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റി അഞ്ച്',
  'उन्नीस सौ पचानवे',
];
const numbers = [
  'zero one two three four five six seven eight nine',
  'பூஜ்ஜியம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது',
  'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത്',
  'शून्य एक दो तीन चार पाँच छह सात आठ नौ',
];
const languageNames = ['English', 'தமிழ்', 'മലയാളം', 'हिन्दी'];
const click = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' }).click();
async function visit(p: Page, lang: Lang, voice: boolean) {
  const i = languages.indexOf(lang);
  const tr = (key: string) =>
    (words as Record<string, string[]>)[key]?.[i] ?? label(key, lang);
  const tap = (key: string) => click(p, tr(key));
  const card = resolve(process.env.CARD_DIR!, `${lang}-${voice}.png`);
  const mobile = '00000001' + i + Number(voice);
  await p.route('**/api/one/speech', (r) =>
    r.fulfill({ json: { configured: false } }),
  );
  await p.addInitScript(
    ({ locale, enabled }) => {
      window.name = 'one-test';
      const record = (code: string) => {
        if (document.documentElement.lang === locale && code !== locale + '-IN')
          document.body.dataset.wrong = 'yes';
      };
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        value: class {},
      });
      Object.defineProperty(window, 'speechSynthesis', {
        value: {
          getVoices: () => (enabled ? [{ lang: locale + '-IN' }] : []),
          speak(u: SpeechSynthesisUtterance) {
            record(u.lang);
            u.onend?.(new Event('end') as SpeechSynthesisEvent);
          },
          cancel() {},
        },
      });
      Object.defineProperty(window, 'SpeechRecognition', {
        value: class {
          lang = '';
          onresult?: (e: unknown) => void;
          onend?: () => void;
          start() {
            if (!enabled) return;
            record(this.lang);
            window.addEventListener('test-speech', this.deliver, {
              once: true,
            });
          }
          deliver = (e: Event) => {
            this.onresult?.({
              results: [[{ transcript: (e as CustomEvent).detail }]],
            });
            this.onend?.();
          };
          abort() {
            window.removeEventListener('test-speech', this.deliver);
          }
        },
      });
    },
    { locale: lang, enabled: voice && !returning },
  );
  await p.goto('/kiosk');
  await click(p, /Tap to start/);
  await click(p, languageNames[i]!);
  const fill = async (s: string) => {
    await p.locator('form input').fill(s);
    await tap('next');
  };
  const say = async (text: string, expected = text) => {
    await expect(p.locator('.wave')).toBeVisible();
    await p.evaluate(
      (v) =>
        window.dispatchEvent(new CustomEvent('test-speech', { detail: v })),
      text,
    );
    const box = p.locator('.heard input');
    await expect(box).toHaveValue(expected);
    await tap('correct');
  };
  const respond = async (k: string) =>
    voice && !returning && k!=='no'&&k!=='yes'?say(tr(k)):tap(k);
  if (returning) {
    await tap('yes');
    await p.locator('input[type=file]').setInputFiles(card);
    await expect(p.locator('h1')).toHaveText(tr('year'));
    for (const digit of '1995') await click(p, digit);
    await tap('next');
    await expect(p.getByText(new RegExp(tr('last')))).toBeVisible();
  } else {
    await respond('no');
    if (voice) {
      await say(names[i]!);
      await say(years[i]!, '1995');
      await respond('female');
      const digits = numbers[i]!.split(' ');
      await say([...mobile].map((v) => digits[Number(v)]).join(' '), mobile);
    } else {
      const field = p.locator('form input');
      await field.focus();
      for (const ch of names[i]!) await p.keyboard.insertText(ch);
      await expect(field).toBeFocused();
      await expect(field).toHaveValue(names[i]!);
      await field.press('Backspace');
      await field.fill('');
      await expect(field).toHaveValue('');
      await fill(names[i]!);
      await fill('1899');
      await expect(p.getByRole('alert')).toBeVisible();
      await fill('199');
      await expect(p.locator('h1')).toHaveText(tr('year'));
      await fill(String(new Date().getFullYear() + 1));
      await expect(p.getByRole('alert')).toBeVisible();
      await tap('clear');
      await expect(field).toHaveValue('');
      await field.pressSequentially('1996');
      await field.press('Backspace');
      await expect(field).toBeFocused();
      await expect(field).toHaveValue('199');
      await click(p, '5');
      await tap('next');
      await tap('female');
      await fill(mobile);
    }
    const qr = await p.locator('img').getAttribute('src');
    writeFileSync(card, Buffer.from(qr!.split(',')[1]!, 'base64'));
  }
  await expect(p.locator('.printable h2')).toHaveText(names[i]!);
  const code = await p.locator('code').innerText();
  await respond('confirm');
  await respond('yes');
  if (returning) {
    await expect(p.locator('h1')).toHaveText(tr('changes'));
    if (voice) {
      await tap('yes');
      await tap('medicineList');
      await tap('next');
      await expect(p.locator('h1')).toHaveText(tr('medicines'));
      await tap('none');
    } else await tap('no');
  } else {
    await expect(p.locator('h1')).toHaveText(tr('tell'));
    await tap('useTouch');
  }
  await respond('fever');
  await tap('next');
  await respond('none');
  await tap('next');
  if (voice && !returning) await say(numbers[i]!.split(' ')[3]!, '3');
  else await fill('3');
  await respond('unknown');
  await respond('chills');
  await respond('next');
  if (!returning) {
    for (let j = 0; j < 3; j++) await respond('none');
  }
  await expect(p.locator('h1')).toHaveText(tr('review'));
  if (i) expect(await p.locator('main').innerText()).not.toMatch(/[a-z]/i);
  await respond('confirm');
  await expect(p.locator('h1')).toHaveText(tr('ticket'));
  expect(await p.locator('body').getAttribute('data-wrong')).toBeNull();
  return { code, number: await p.locator('.number').innerText() };
}
test(`Four-language ID history: ${returning ? 'rescan after restart' : 'typed and simulated speech registration'}`, async ({
  browser,
}) => {
  test.setTimeout(420000);
  const d = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await d.addInitScript(() => {
    window.name = 'one-test';
  });
  await d.goto('/doctor');
  await d.getByLabel('Username or Email').fill('doctor.gm@demo.test');
  await d.getByLabel('Password', { exact: true }).fill('Demo@12345');
  await click(d, 'Sign in');
  await expect(d.getByText('Today’s queue')).toBeVisible();
  for (const lang of languages)
    for (const voice of [false, true])
      await test.step(`${lang}: ${voice ? 'voice' : 'typing'}`, async () => {
        const p = await browser.newPage({
          viewport: { width: 390, height: 844 },
        });
        try {
          const { number, code } = await visit(p, lang, voice);
          const btn = d.locator('aside button').filter({ hasText: number });
          await btn.click();
          await expect(d.locator('article code')).toHaveText(code);
          await expect(d.locator('article h2').last()).toContainText(
            String(new Date().getFullYear() - 1995),
          );
          const note = `Fictional visit ${lang} ${voice}`;
          if (returning) {
            await d.locator('.history > summary').click();
            await expect(d.locator('.history')).toContainText(note);
            for (const text of [
              'Fever',
              'Chills',
              'How many days? · 3',
              'Previous illnesses?',
              'Any allergies?',
              'What medicines do you take now?',
            ])
              await expect(d.locator('.history')).toContainText(text);
            await expect(
              d.locator('.line').filter({ hasText: 'unchanged' }),
            ).toHaveCount(voice ? 2 : 3);
          } else {
            for (let j = 0; j < 12; j++) {
              await click(d, /Call next/);
              await expect(d.locator('article .row b')).toHaveText('CALLED');
              if (
                (await d.locator('article h2').first().innerText()) === number
              )
                break;
              await btn.click();
            }
            await click(d, 'Start consultation');
            await d.getByLabel('Doctor notes').fill(note);
            await click(d, 'Verify and save');
            await expect(d.getByText(/Verified · Version 1/)).toBeVisible();
            await click(d, 'Complete');
            await expect(d.locator('article .row b')).toHaveText('COMPLETED');
          }
        } finally {
          await p.close();
        }
      });
  await d.close();
});
