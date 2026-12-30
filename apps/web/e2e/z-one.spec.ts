import { test, expect, type Page } from '@playwright/test';
import { label, languages, type Lang } from '@medichain/shared';
import words from '../src/pages/one/words.json';
const click = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' }).click();
async function open(p: Page, path = '/kiosk') {
  await p.addInitScript(() => {
    window.name = 'one-test';
  });
  await p.goto(path);
}
async function snap(p: Page, name: string) {
  await p.mouse.move(0, 0);
  await p.screenshot({
    path: `test-results/screens/one-${name}.png`,
    fullPage: true,
    style:
      '.printable img,code {filter:blur(10px)} footer {position:static} *{transition:none!important}',
  });
}
async function fever(p: Page, lang: Lang) {
  const i = languages.indexOf(lang);
  const tap = (k: string) =>
    click(p, (words as Record<string, string[]>)[k]?.[i] ?? label(k, lang));
  const fill = async (s: string) => {
    await p.locator('form input').fill(s);
    await tap('next');
  };
  await click(p, /Tap to start/);
  await click(p, ['English', 'தமிழ்', 'മലയാളം', 'हिन्दी'][i]!);
  await tap('no');
  await fill('Demo One ' + lang);
  await fill(String(new Date().getFullYear() - 31));
  await tap('female');
  await fill('000000000' + i);
  const qr = await p.locator('img').getAttribute('src');
  await tap('confirm');
  await tap('yes');
  await expect(p.locator('h1')).toHaveText(words.tell[i]!);
  await tap('useTouch');
  await expect(p.locator('h1')).toHaveText(label('problem', lang));
  if (lang === 'ta' || lang === 'en') await snap(p, lang);
  await tap('fever');
  await tap('next');
  await tap('none');
  await tap('next');
  await fill('3');
  await tap('unknown');
  await tap('chills');
  await tap('next');
  for (let j = 0; j < 3; j++) await tap('none');
  await expect(p.locator('h1')).toHaveText(words.review[i]!);
  await tap('confirm');
  await expect(p.locator('.number')).toHaveText(/GM-\d+/);
  return Buffer.from(qr!.split(',')[1]!, 'base64');
}
test('One: touch fever, live assigned doctor, verification, correction, scanned return and instant emergency', async ({
  page: p,
  browser,
}) => {
  const d = await browser.newPage({ viewport: { width: 1280, height: 960 } });
  await open(d, '/doctor');
  await expect(d).toHaveURL(/\/doctor\/login$/);
  await d.getByLabel('Username or Email').fill('doctor.gm@demo.test');
  await d.getByLabel('Password', { exact: true }).fill('wrong-pass');
  await click(d, 'Show password');
  await expect(d.getByLabel('Password', { exact: true })).toHaveAttribute(
    'type',
    'text',
  );
  await click(d, 'Hide password');
  await click(d, 'Sign in');
  await expect(d.getByRole('alert')).toContainText(/Unable to sign in/i);
  await d.getByLabel('Password', { exact: true }).fill('Demo@12345');
  await click(d, 'Sign in');
  await expect(d.getByText('Today’s queue')).toBeVisible();
  await expect(d).toHaveURL(/\/doctor$/);
  await expect(d.getByLabel("Today's counts")).toBeVisible();
  for (const f of ['All', 'Emergency', 'Waiting', 'Completed']) {
    await expect(d.getByRole('button', { name: f, exact: true })).toBeVisible();
  }
  await open(p);
  await snap(p, 'welcome');
  const card = await fever(p, 'en');
  const number = (await p.locator('.number').innerText()).trim();
  await expect(p.getByRole('button', { name: 'Finish' })).toBeInViewport({
    ratio: 1,
  });
  await expect(p.getByRole('button', { name: 'Download' })).toBeVisible();
  await expect(p.getByRole('button', { name: 'Slower voice' })).toBeVisible();
  await expect(
    p.getByRole('button', { name: 'Repeat question' }),
  ).toBeVisible();
  expect(
    await p.evaluate(
      () =>
        document.querySelector('.printable + .actions')!.getBoundingClientRect()
          .bottom <=
        document.querySelector('footer')!.getBoundingClientRect().top,
    ),
  ).toBe(true);
  await snap(p, 'ticket');
  const button = d.locator('aside button').filter({ hasText: number });
  await button.click();
  await expect(
    d.locator('article h2').filter({ hasText: /Demo One en/ }),
  ).toBeVisible();
  await expect(
    d.locator('.line').filter({ hasText: 'How many days?' }).locator('strong'),
  ).toHaveText('3');
  await expect(d.getByText(/Patient reported/)).toBeVisible();
  for (let i = 0; i < 15; i++) {
    await click(d, /Call next/);
    await expect(d.locator('article .row b')).toHaveText('CALLED');
    if ((await d.locator('article h2').first().innerText()) === number) break;
    await button.click();
  }
  await click(d, 'Start consultation');
  await d.getByLabel('Doctor notes').fill('Reviewed with demo patient');
  await d.getByLabel('Prescription').fill('Paracetamol 500mg TDS');
  await expect(d.getByRole('button', { name: 'Print summary' })).toBeVisible();
  await click(d, 'Verify and save');
  await expect(d.getByText(/Verified · Version 1/)).toBeVisible();
  await expect(d.getByText('Sealed', { exact: true })).toBeVisible({
    timeout: 35000,
  });
  await click(d, 'Check record');
  await expect(d.locator('output')).toHaveText('Unchanged');
  await snap(d, 'doctor');
  await click(d, 'Test altered copy');
  await expect(d.locator('output')).toHaveText('Test copy · Changed');
  await d.getByLabel('Doctor notes').fill('Second version');
  await click(d, 'Verify and save');
  await expect(d.getByText(/Verified · Version 2/)).toBeVisible();
  await click(d, 'Complete');
  await expect(d.locator('article .row b')).toHaveText('COMPLETED');
  await click(p, 'Finish');
  await click(p, /Tap to start/);
  await click(p, 'English');
  await click(p, 'Yes');
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: card });
  await expect(p.locator('h1')).toHaveText(words.year[0]!);
  await p.locator('form input').fill(String(new Date().getFullYear() - 31));
  await click(p, 'Continue');
  await expect(p.getByText(/Last visit/)).toBeVisible();
  await click(p, 'Confirm');
  await click(p, 'Yes');
  await expect(p.locator('h1')).toHaveText(label('changes', 'en'));
  await click(p, 'No');
  await click(p, 'Chest pain');
  await expect(d.getByRole('button', { name: 'Acknowledge' })).toBeVisible({
    timeout: 5000,
  });
  await expect(p.getByText(/Please tell hospital staff/)).toBeVisible();
  await click(d, 'Review');
  await expect(d.locator('.history > summary')).toContainText('(2)');
  await snap(d, 'alert');
  await click(d, 'Acknowledge');
  await click(d, 'Move first');
  await d.getByLabel('Reason').fill('Reviewed at desk');
  await click(d, 'Confirm move');
  await expect(d.getByText('Move first')).toHaveCount(0);
  await d.locator('.history > summary').click();
  await expect(d.getByText('Reviewed with demo patient')).toBeVisible();
  await click(d, 'Sign out');
  await expect(d).toHaveURL(/\/doctor\/login$/);
  await d.goto('/doctor');
  await expect(d).toHaveURL(/\/doctor\/login$/);
  await d.close();
});
test('Home page: Patient Check-in, Doctor Login link, How it works, and demo notice', async ({
  page,
}) => {
  await open(page, '/');
  await expect(
    page.getByRole('heading', { name: 'MediChain OP' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Patient Check-in' }),
  ).toHaveAttribute('href', '/kiosk');
  await expect(
    page.getByRole('link', { name: 'Doctor Login' }),
  ).toHaveAttribute('href', '/doctor/login');
  await expect(page.getByText('1. Speak')).toBeVisible();
  await expect(page.getByText('2. Get ticket')).toBeVisible();
  await expect(page.getByText('3. See doctor')).toBeVisible();
  await expect(
    page.getByText('Demo only. Do not enter real patient information.'),
  ).toBeVisible();
});
for (const lang of languages.slice(1))
  test(`One: complete touch check-in in ${lang}`, async ({ page }) => {
    await open(page);
    await fever(page, lang);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
test('One: warning and automatic clear while entering a name', async ({
  page,
}) => {
  await page.clock.install();
  await open(page);
  await click(page, /Tap to start/);
  await click(page, 'English');
  await click(page, 'No');
  await page.locator('form input').fill('Fictional draft');
  await page.clock.fastForward(76000);
  await expect(page.locator('.warning')).toBeVisible();
  await page.clock.fastForward(15000);
  await expect(page.getByText(/Tap to start/)).toBeVisible();
  await expect(page.locator('input')).toHaveCount(0);
});
test('One: browser fallback finishes playback before listening, confirms speech and stops after two failures', async ({
  page,
}) => {
  await page.route('**/api/one/speech', (r) =>
    r.fulfill({ json: { configured: false } }),
  );
  await page.addInitScript(() => {
    let playing = false,
      calls = 0;
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {},
    });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        speak(u: SpeechSynthesisUtterance) {
          playing = true;
          setTimeout(() => {
            playing = false;
            u.onend?.(new Event('end') as SpeechSynthesisEvent);
          }, 25);
        },
        cancel() {
          playing = false;
        },
        getVoices() {
          return ['en', 'ta', 'ml', 'hi'].map((l) => ({ lang: l + '-IN' }));
        },
      },
    });
    Object.defineProperty(window, 'SpeechRecognition', {
      value: class {
        onresult?: (e: unknown) => void;
        onerror?: () => void;
        onend?: () => void;
        abort() {}
        start() {
          if (playing) throw Error('overlap');
          document.body.dataset.calls = String(++calls);
          if (calls === 1)
            this.onresult?.({ results: [[{ transcript: 'English' }]] });
          else this.onerror?.();
          this.onend?.();
        }
      },
    });
  });
  await open(page);
  await click(page, /Tap to start/);
  await expect(page.locator('.heard')).toContainText('You said: English');
  await click(page, 'Correct');
  await expect(page.locator('h1')).toHaveText(words.card[0]!);
  await expect(page.locator('body')).toHaveAttribute('data-calls', '3');
  await expect(page.locator('.assist button').first()).toHaveText(
    'Touch only',
  );
  await click(page, 'No');
  await expect(page.locator('h1')).toHaveText(words.name[0]!);
});
