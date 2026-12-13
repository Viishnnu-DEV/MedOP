import lighthouse from 'lighthouse';
import console from 'node:console';
import puppeteer from 'puppeteer-core';
import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { URL } from 'node:url';
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 19328,
  base = 'http://localhost:5174';
const context = await chromium.launchPersistentContext('', {
  executablePath: existsSync(chrome) ? chrome : undefined,
  args: [`--remote-debugging-port=${port}`],
});
async function measure(label, url, tab) {
  const { lhr } = await lighthouse(
    url,
    {
      port,
      output: 'json',
      logLevel: 'error',
      disableStorageReset: true,
      onlyCategories: ['performance', 'accessibility'],
    },
    undefined,
    tab,
  );
  if (
    lhr.runtimeError ||
    new URL(lhr.finalDisplayedUrl).pathname !== new URL(url).pathname
  )
    throw Error('Measurement navigation failed');
  const { performance, accessibility } = lhr.categories;
  console.log(
    label,
    'performance',
    Math.round(performance.score * 100),
    'accessibility',
    Math.round(accessibility.score * 100),
  );
  for (const ref of [...performance.auditRefs, ...accessibility.auditRefs]) {
    const audit = lhr.audits[ref.id];
    if (ref.weight && audit.score !== null && audit.score < 0.9)
      console.log(ref.id, audit.displayValue ?? '');
  }
}
try {
  await measure('Landing', base + '/');
  const page = await context.newPage();
  await page.goto(base + '/login');
  await page.getByLabel('Email or phone').fill('patient.a@demo.test');
  await page.getByLabel('Password', { exact: true }).fill('Demo@12345');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Hospital', exact: true })
    .selectOption({ label: 'DemoCare Hospital' });
  await page
    .getByRole('combobox', { name: 'Department', exact: true })
    .selectOption({ label: 'General Medicine · Open' });
  await page.getByRole('button', { name: 'Request token' }).click();
  await page.getByAltText('Scannable reference for this token').waitFor();
  const connection = await puppeteer.connect({
    browserURL: `http://127.0.0.1:${port}`,
    defaultViewport: null,
  });
  try {
    const tab = (await connection.pages()).find((p) => p.url() === page.url());
    if (!tab) throw Error('Ticket tab unavailable');
    await measure('Ticket (authenticated revisit)', page.url(), tab);
    await page.getByAltText('Scannable reference for this token').waitFor();
  } finally {
    await connection.disconnect();
  }
} finally {
  await context.close();
}
