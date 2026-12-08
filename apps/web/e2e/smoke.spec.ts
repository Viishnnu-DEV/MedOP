import { test, expect, type Page } from '@playwright/test';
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
    await login(admin, 'admin');
    await admin.getByRole('button', { name: 'Run anchoring now' }).click();
    await expect(admin.getByText('CONFIRMED', { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await login(auditor, 'auditor');
    await auditor
      .getByRole('listitem')
      .filter({ hasText: 'CONSULTATION_COMPLETED' })
      .getByRole('button', { name: 'Verify event' })
      .click();
    await expect(
      auditor.getByRole('heading', { name: 'VERIFIED', exact: true }),
    ).toBeVisible();
    await auditor.getByRole('button', { name: 'Verify batch' }).click();
    await expect(
      auditor.getByRole('heading', { name: 'VERIFIED', exact: true }),
    ).toHaveCount(4);
  } finally {
    await Promise.all([patient, doctor, admin, auditor].map((p) => p.close()));
  }
});
