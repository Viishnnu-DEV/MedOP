import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
test('new patient can register, sign out and sign back in with a masked password',async({page})=>{
  const email=`signup-${randomUUID()}@demo.test`,secret=randomUUID();
  await page.goto('/register');
  await page.getByLabel('Display name').fill('Synthetic patient');
  await page.getByLabel('Email',{exact:true}).fill(email.toUpperCase());
  const password=page.getByLabel('Password (at least 10 characters)',{exact:true});
  await password.fill('short');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  expect(await password.evaluate(input=>(input as HTMLInputElement).validity.tooShort)).toBe(true);
  await password.fill(secret);
  await page.getByRole('button',{name:'Show password'}).click();
  await expect(password).toHaveAttribute('type','text');
  await page.getByRole('button',{name:'Hide password'}).click();
  await expect(password).toHaveAttribute('type','password');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Plan your visit'})).toBeVisible();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/login');
  await page.getByLabel('Email or phone').fill(email);
  await page.getByLabel('Password',{exact:true}).fill(secret);
  await page.getByRole('button',{name:'Show password'}).click();
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Plan your visit'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Plan your visit'})).toBeVisible();
});
async function login(page: Page, alias: string) {
  await page.goto('/login');
  await page.getByLabel('Email or phone').fill(`${alias}@demo.test`);
  await page.getByLabel('Password', { exact: true }).fill('Demo@12345');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/desk$/);
}
test('patient to completed consultation to verified on-chain commitment', async ({
  browser,
}) => {
  const patient = await browser.newPage(),
    doctor = await browser.newPage(),
    admin = await browser.newPage(),
    auditor = await browser.newPage();
  try {
    await login(patient, 'patient.a');
    await patient
      .getByRole('combobox', { name: 'Hospital', exact: true })
      .selectOption({ label: 'DemoCare Hospital' });
    await patient
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption({ label: 'General Medicine · Open' });
    await patient
      .getByRole('button', { name: 'Request token', exact: true })
      .click();
    await expect(patient.getByText('GM-014', { exact: true })).toBeVisible();
    await expect(
      patient.getByRole('img', { name: 'Scannable reference for this token' }),
    ).toBeVisible();
    await login(doctor, 'doctor.gm');
    await doctor
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption({ label: 'General Medicine' });
    await doctor
      .getByRole('button', { name: 'Call next', exact: true })
      .click();
    await doctor
      .getByRole('button', { name: 'Start consultation', exact: true })
      .click();
    await doctor
      .getByRole('button', { name: 'Complete consultation', exact: true })
      .click();
    await expect(patient.getByText('COMPLETED', { exact: true })).toBeVisible({
      timeout: 15000,
    });
    await patient.getByLabel('Queue rating').selectOption('5');
    await patient.getByRole('button',{name:'Save feedback'}).click();
    await expect(patient.getByText('Feedback received.')).toBeVisible();
    await patient.getByRole('link',{name:'Visit receipt'}).click();
    await expect(patient.getByRole('heading',{name:'TOKEN_ISSUED'})).toBeVisible();
    await login(admin, 'admin');
    await expect(admin.getByText('Hourly load · UTC')).toBeVisible();
    await admin.getByRole('button', { name: 'Run anchoring now' }).click();
    await expect(admin.getByText('CONFIRMED', { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await login(auditor, 'auditor');
    await auditor
      .getByRole('listitem')
      .filter({ hasText: 'CONSULTATION_COMPLETED' })
      .first()
      .getByRole('button', { name: 'Verify event' })
      .click();
    await expect(
      auditor.getByRole('heading', { name: 'VERIFIED', exact: true }),
    ).toBeVisible();
    await auditor.getByRole('button', { name: 'Verify batch' }).click();
    await expect(auditor.locator('.roots').first()).toContainText('On-chain root');
    await expect(
      auditor.getByRole('heading', { name: 'VERIFIED', exact: true }),
    ).toHaveCount(28,{timeout:30000});
  } finally {
    await Promise.all([patient, doctor, admin, auditor].map((p) => p.close()));
  }
});
