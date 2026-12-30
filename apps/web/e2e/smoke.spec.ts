import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { Wallet } from 'ethers';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { quality } from './quality';
test('public introduction, gallery and remembered preferences', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Advanced', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Simple mode' })).toBeVisible();
  await expect(page.locator('#content')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#content')).toBeFocused();
  await page.getByRole('link', { name: 'FAQs' }).click();
  await page.getByText('Where do I find my token?').click();
  await expect(page.getByText(/^Sign in and open My desk/)).toBeVisible();
  await page.getByRole('button', { name: 'Explore in 3D' }).click();
  await page.getByTitle('Advance demo token').click();
  await expect(page.getByTitle('Advance demo token')).toContainText(
    'You are next',
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await quality(page, 'landing');
  await page.goto('/design');
  await page.getByRole('button', { name: 'Open modal' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Language').selectOption('ta');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  for (const [lang, text] of [
    ['ml', 'പ്രവേശിക്കുക'],
    ['te', 'సైన్ ఇన్'],
  ] as const) {
    await page.getByLabel('Language').selectOption(lang);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await page.goto('/');
    await expect(page.locator('.arrival-actions')).toContainText(text);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
  }
});
test('new patient can register, sign out and sign back in with a masked password', async ({
  page,
}) => {
  const email = `signup-${randomUUID()}@demo.test`,
    secret = randomUUID();
  await page.goto('/register');
  await page.getByLabel('Display name').fill('Synthetic patient');
  await page.getByLabel('Email', { exact: true }).fill(email.toUpperCase());
  const password = page.getByLabel('Password (at least 10 characters)', {
    exact: true,
  });
  await password.fill('short');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  expect(
    await password.evaluate(
      (input) => (input as HTMLInputElement).validity.tooShort,
    ),
  ).toBe(true);
  await password.fill(secret);
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Plan your visit' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/login');
  await page.getByText('Use an authenticator code').click();
  await expect(
    page.getByLabel('Authenticator code (if enabled)'),
  ).toBeVisible();
  await page.getByLabel('Email or phone').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Show password' }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Plan your visit' }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Plan your visit' }),
  ).toBeVisible();
});
async function login(page: Page, alias: string, advanced = true) {
  await page.goto('/login');
  if (advanced) {
    await page.getByRole('button', { name: 'Advanced', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Simple mode' }),
    ).toBeVisible();
  }
  await page.getByLabel('Email or phone').fill(`${alias}@demo.test`);
  await page.getByLabel('Password', { exact: true }).fill('Demo@12345');
  // Fast hosts can exhaust the shared localhost login allowance. Honour the
  // API's reset time once, without disabling or relaxing the production limit.
  const submit = async () => {
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith('/api/auth/login') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    return response;
  };
  const response = await submit();
  if (response.status() === 429) {
    const seconds = Number(response.headers()['retry-after']);
    expect(seconds).toBeGreaterThanOrEqual(0);
    expect(seconds).toBeLessThanOrEqual(60);
    await page.waitForTimeout((seconds + 1) * 1000);
    await page.getByLabel('Password', { exact: true }).fill('Demo@12345');
    expect((await submit()).ok()).toBe(true);
  } else expect(response.ok()).toBe(true);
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
    await expect(
      patient.getByRole('heading', { name: 'Your tokens' }),
    ).toBeVisible();
    await quality(patient, 'desk');
    await patient.getByRole('link', { name: 'Manage permissions' }).click();
    await expect(patient.getByText('No decisions yet.')).toBeVisible();
    await patient
      .getByRole('button', { name: 'Allow: Visit questionnaire' })
      .click();
    await expect(patient.getByText('Choice saved.')).toBeVisible();
    await patient.reload();
    const withdraw = patient.getByRole('button', {
      name: 'Withdraw: Visit questionnaire',
    });
    await expect(withdraw).toBeVisible();
    await quality(patient, 'permissions');
    await patient.context().setOffline(true);
    await expect(
      patient.getByText('Reconnect to review or change permissions.'),
    ).toBeVisible();
    await patient.context().setOffline(false);
    await withdraw.click();
    await expect(patient.getByText(/Withdrawn · Policy v1/)).toBeVisible();
    await patient
      .getByRole('button', { name: 'Verify record' })
      .first()
      .click();
    await expect(patient.getByText(/Pending confirmation/)).toBeVisible();
    await patient.getByRole('link', { name: /Back to desk/ }).click();
    await patient
      .getByRole('combobox', { name: 'Hospital', exact: true })
      .selectOption({ label: 'DemoCare Hospital' });
    await patient
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption({ label: 'General Medicine · Open' });
    await patient.reload();
    await expect(
      patient
        .getByRole('combobox', { name: 'Department', exact: true })
        .locator('option:checked'),
    ).toHaveText('General Medicine · Open');
    await patient
      .getByRole('button', { name: 'Request token', exact: true })
      .click();
    await expect(patient.getByText('GM-014', { exact: true })).toBeVisible();
    await expect(
      patient.getByRole('img', { name: 'Scannable reference for this token' }),
    ).toBeVisible();
    await quality(patient, 'ticket');
    const nurse = await browser.newPage();
    try {
      await login(nurse, 'nurse.gm');
      await expect(nurse.getByText('GM-014', { exact: true })).toBeVisible();
      await expect(
        nurse.getByRole('button', { name: 'Call next' }),
      ).toHaveCount(0);
      await expect(
        nurse
          .getByRole('combobox', { name: 'Department', exact: true })
          .locator('option'),
      ).toHaveCount(1);
      await quality(nurse, 'nurse');
      await nurse.getByRole('button', { name: 'Arrived', exact: true }).click();
      await expect(nurse.getByText('No matching tokens.')).toBeVisible();
      await nurse.getByRole('button', { name: 'Waiting', exact: true }).click();
      await expect(nurse.getByText('GM-014', { exact: true })).toBeVisible();
    } finally {
      await nurse.close();
    }
    await patient.getByRole('link', { name: 'Back to desk' }).click();
    await patient
      .getByRole('link', { name: /GM-014.*Open live queue/ })
      .click();
    await expect(
      patient.getByAltText('Scannable reference for this token'),
    ).toBeVisible();
    await patient.evaluate(() =>
      navigator.serviceWorker.ready.then(() => true),
    );
    await patient.reload();
    await expect(
      patient.getByAltText('Scannable reference for this token'),
    ).toBeVisible();
    await patient.context().setOffline(true);
    const onlineTicket = patient.url();
    await patient.reload();
    await expect(patient.getByAltText('Saved token QR')).toBeVisible();
    await patient.context().setOffline(false);
    await patient.goto(onlineTicket);
    await expect(patient.getByText('GM-014', { exact: true })).toBeVisible();
    await login(doctor, 'doctor.gm');
    await doctor
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption({ label: 'General Medicine' });
    await expect(doctor.getByText('GM-014', { exact: true })).toBeVisible();
    await quality(doctor, 'doctor');
    await doctor.keyboard.press('Control+k');
    await expect(doctor.getByRole('dialog')).toBeVisible();
    await doctor.keyboard.press('Escape');
    await doctor.getByText('Pause calls', { exact: true }).click();
    await expect(
      doctor.getByRole('button', { name: 'Call next', exact: true }),
    ).toBeDisabled();
    await doctor.getByLabel('Announcement').selectOption('Delay: 10 minutes');
    await expect(patient.getByText('Delay: 10 minutes')).toBeVisible({
      timeout: 15000,
    });
    await doctor.getByText('Resume calls', { exact: true }).click();
    await expect(
      doctor.getByRole('button', { name: 'Call next', exact: true }),
    ).toBeEnabled();
    await doctor.keyboard.press('n');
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
    await patient.getByRole('button', { name: 'Save feedback' }).click();
    await expect(patient.getByText('Feedback received.')).toBeVisible();
    await patient.getByRole('link', { name: 'Visit receipt' }).click();
    await expect(
      patient.getByRole('heading', { name: 'TOKEN_ISSUED' }),
    ).toBeVisible();
    await quality(patient, 'receipt');
    await login(admin, 'admin');
    await expect(admin.getByText('Hourly load · UTC')).toBeVisible();
    await expect(admin.getByText('Mean wait to first call')).toBeVisible();
    await quality(admin, 'analytics');
    await admin.getByRole('button', { name: 'Run anchoring now' }).click();
    await expect(admin.getByText('CONFIRMED', { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await patient.getByRole('button', { name: 'Refresh proofs' }).click();
    await expect(patient.getByText('4 of 4 events verified')).toBeVisible();
    await patient.goto('/permissions');
    await expect(
      patient.getByRole('button', { name: 'Verify record' }),
    ).toHaveCount(2);
    for (const decision of await patient
      .getByRole('button', { name: 'Verify record' })
      .all())
      await decision.click();
    await expect(patient.getByText(/Verified · unchanged/)).toHaveCount(2);
    await quality(patient, 'verified-permissions');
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
    await auditor.locator('.verification').scrollIntoViewIfNeeded();
    await quality(auditor, 'audit');
    await auditor.getByRole('button', { name: 'Verify batch' }).click();
    await expect(auditor.locator('.roots').first()).toContainText(
      'On-chain root',
    );
    await expect(
      auditor.getByRole('heading', { name: 'VERIFIED', exact: true }),
    ).toHaveCount(28, { timeout: 30000 });
  } finally {
    await Promise.all([patient, doctor, admin, auditor].map((p) => p.close()));
  }
});
test('dependent check-in, hold decision, reception arrival and public display', async ({
  browser,
}) => {
  const patient = await browser.newPage(),
    staff = await browser.newPage(),
    tv = await browser.newPage();
  try {
    await login(staff, 'reception');
    const department = staff.getByRole('combobox', {
      name: 'Department',
      exact: true,
    });
    await department.selectOption({ label: 'Pediatrics' });
    const id = await department.inputValue();
    await staff.getByRole('button', { name: 'Check-in poster' }).click();
    await expect(staff.getByAltText('Department check-in QR')).toBeVisible();
    await staff.getByRole('button', { name: 'Check-in poster' }).click();
    await tv.goto('/display/' + id);
    await login(patient, 'patient.b');
    await patient.getByText('Add dependent').click();
    await patient.getByLabel('Nickname only').fill('Sample');
    await patient.getByText('Save profile').click();
    await expect(patient.getByLabel('Visit for')).not.toHaveValue('');
    await patient
      .getByRole('combobox', { name: 'Hospital', exact: true })
      .selectOption({ label: 'DemoCare Hospital' });
    await patient
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption(id);
    await patient.getByRole('button', { name: 'Request token' }).click();
    await expect(tv.getByText('PED-001')).toBeVisible({ timeout: 15000 });
    await patient.getByRole('button', { name: 'Running late' }).click();
    await staff
      .getByRole('button', { name: 'Approve 10 min' })
      .click({ timeout: 15000 });
    await expect(patient.getByText(/APPROVED/)).toBeVisible({ timeout: 15000 });
    await staff.getByRole('button', { name: 'Mark arrived' }).click();
    await expect(staff.getByText(/✓ Arrived/)).toBeVisible();
    await quality(staff, 'reception');
    await patient.locator('.inbox summary').click();
    await expect(patient.getByText(/You are next/)).toBeVisible();
    await quality(tv, 'display');
  } finally {
    await Promise.all([patient, staff, tv].map((p) => p.close()));
  }
});
test('optional intake resumes, staff escalate manually, record vitals, verify and complete', async ({
  browser,
}) => {
  const patient = await browser.newPage(),
    nurse = await browser.newPage(),
    doctor = await browser.newPage(),
    earlier = await browser.newPage();
  try {
    await login(earlier, 'patient.b');
    await earlier
      .getByRole('combobox', { name: 'Hospital', exact: true })
      .selectOption({ label: 'DemoCare Hospital' });
    await earlier
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption({ label: 'General Medicine · Open' });
    await earlier
      .getByRole('button', { name: 'Request token', exact: true })
      .click();
    await expect(earlier.getByText('GM-015', { exact: true })).toBeVisible();
    await login(patient, 'patient.a');
    await patient.getByRole('link', { name: 'Manage permissions' }).click();
    for (const purpose of [
      'Visit questionnaire',
      'Care team access',
      'Document storage',
      'Read text from documents',
    ]) {
      await patient.getByRole('button', { name: `Allow: ${purpose}` }).click();
      await expect(
        patient.getByRole('button', { name: `Withdraw: ${purpose}` }),
      ).toBeVisible();
    }
    await patient.getByRole('link', { name: /Back to desk/ }).click();
    await patient
      .getByRole('combobox', { name: 'Hospital', exact: true })
      .selectOption({ label: 'DemoCare Hospital' });
    await patient
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption({ label: 'General Medicine · Open' });
    await patient
      .getByRole('button', { name: 'Request token', exact: true })
      .click();
    test.setTimeout(300000);
    await patient.getByRole('link', { name: /AYUSH & FHIR/ }).click();
    const exchangeUrl = patient.url();
    await patient.getByLabel('AYUSH system').selectOption('Siddha');
    await patient.getByLabel('Practices or therapies').fill('Demo practice');
    await patient.getByLabel('Products or preparations').fill('Demo product K');
    await patient.getByLabel('Duration of use').fill('17 days');
    await quality(patient, 'ayush');
    await patient.getByRole('button', { name: 'Save AYUSH details' }).click();
    await expect(
      patient.getByText('Demo product K', { exact: true }),
    ).toBeVisible();
    await patient.getByRole('button', { name: 'Link demo ID' }).click();
    const sandbox = await patient.getByText(/^DEMO-[0-9A-F]{16}$/).innerText();
    await patient.getByRole('link', { name: /Back to token/ }).click();
    await uploadScan(patient);
    await patient.getByRole('link', { name: 'Back to token' }).click();
    await patient.getByRole('link', { name: /Visit questionnaire/ }).click();
    const click = (name: string) =>
      patient.getByRole('button', { name, exact: true }).click();
    await click('Yes');
    await expect(
      patient.getByText(/Please tell hospital staff now/),
    ).toBeVisible();
    await expect(patient.getByText('Sudden face drooping?')).toBeVisible();
    await patient.reload();
    await expect(patient.getByText('Sudden face drooping?')).toBeVisible();
    for (const question of [
      'Sudden arm weakness?',
      'Sudden trouble speaking?',
      'Severe difficulty breathing now?',
      'Where is the discomfort?',
    ]) {
      await click('No');
      await expect(patient.getByText(question)).toBeVisible();
    }
    await quality(patient, 'intake');
    await click('2 Chest');
    await click('Save and continue');
    await click('4');
    await click('Save and continue');
    for (const question of [
      'What brings you here today?',
      'Any relevant history?',
      'Which medicines do you take?',
      'Any allergies?',
    ]) {
      await expect(patient.getByText(question)).toBeVisible();
      await click('Sample text');
      await click('Save and continue');
    }
    await expect(patient.getByText(/Answers saved/)).toBeVisible();
    await login(nurse, 'nurse.gm');
    await expect(nurse.getByText(/Chest pain now/)).toBeVisible();
    await quality(nurse, 'staff-alert');
    await nurse
      .getByRole('button', { name: 'Acknowledge', exact: true })
      .click();
    await expect(nurse.getByText(/Response:/)).toBeVisible();
    await nurse
      .locator('.nurse-queue li')
      .filter({ hasText: 'GM-016' })
      .getByRole('button', { name: 'Vitals & escalation' })
      .click();
    const room = nurse.getByRole('dialog');
    await room.getByText('Move ahead in queue').click();
    await room
      .getByLabel('Reason for escalation')
      .fill('Synthetic staff review');
    await room.getByRole('button', { name: 'Confirm escalation' }).click();
    await expect(room.getByText(/Order adjusted/)).toBeVisible();
    await room.getByLabel('Pulse', { exact: true }).fill('70');
    await room.getByLabel('Temperature', { exact: true }).fill('36.7');
    await room.getByRole('button', { name: 'Save vitals' }).click();
    await expect(room.getByText('70', { exact: true })).toBeVisible();
    await quality(nurse, 'vitals');
    const signer = Wallet.createRandom();
    await doctor.exposeFunction('demoSign', async (raw: string) => {
      const { domain, types, message } = JSON.parse(raw);
      delete types.EIP712Domain;
      expect(raw).not.toMatch(
        /Synthetic assessment|Synthetic follow-up|@demo.test|GM-016/,
      );
      return signer.signTypedData(domain, types, message);
    });
    await doctor.addInitScript((address) => {
      Object.assign(window, {
        ethereum: {
          request: async ({
            method,
            params,
          }: {
            method: string;
            params: string[];
          }) => {
            if (method === 'eth_chainId') return '0x7a69';
            if (method === 'eth_requestAccounts') return [address];
            if (method !== 'eth_signTypedData_v4')
              throw Error('Unexpected request');
            return (
              window as unknown as {
                demoSign: (raw: string) => Promise<string>;
              }
            ).demoSign(params[1]!);
          },
        },
      });
    }, signer.address);
    await login(doctor, 'doctor.gm');
    await doctor.goto('/profile');
    await doctor.getByLabel('Current account password').fill('Demo@12345');
    await doctor.getByRole('button', { name: 'Link demo wallet' }).click();
    await expect(
      doctor.getByText('Wallet linked', { exact: true }),
    ).toBeVisible();
    await doctor.goto('/desk');
    await doctor
      .getByRole('combobox', { name: 'Department', exact: true })
      .selectOption({ label: 'General Medicine' });
    await doctor
      .getByRole('button', { name: 'Call next', exact: true })
      .click();
    const row = doctor.locator('.queue-row').filter({ hasText: 'GM-016' });
    await row.getByRole('button', { name: 'Start consultation' }).click();
    await expect(
      row.getByRole('button', { name: 'Complete consultation' }),
    ).toBeVisible();
    await row.getByRole('button', { name: 'Review visit' }).click();
    const review = doctor.getByRole('dialog');
    await review
      .getByRole('textbox', { name: 'Chief complaint' })
      .fill('Fictional example');
    await review
      .getByRole('button', { name: 'Verify Chief complaint' })
      .click();
    await expect(review.getByText(/Original · Patient Reported/)).toBeVisible();
    await expect(
      review.getByLabel('Products or preparations', { exact: true }),
    ).toHaveValue('Demo product K');
    await review
      .getByLabel('Products or preparations', { exact: true })
      .fill('Reviewed product K');
    await review
      .getByRole('button', { name: 'Verify Products or preparations' })
      .click();
    await expect(
      review.getByText('Original · Patient Reported: Demo product K'),
    ).toBeVisible();
    await review.getByLabel('Assessment').fill('Synthetic assessment');
    await review.getByLabel('Follow-up').fill('Synthetic follow-up');
    await review.getByRole('button', { name: 'Save notes' }).click();
    await expect(
      review
        .locator('.visit-event')
        .filter({ hasText: 'Synthetic assessment' }),
    ).toBeVisible();
    await review.evaluate((el) => el.scrollTo(0, 0));
    await quality(doctor, 'clinical-review');
    await reviewScan(doctor);
    await review.getByRole('button', { name: 'Sign saved notes' }).click();
    await expect(review.getByText(/Signature valid/)).toBeVisible();
    const anchorAdmin = await browser.newPage();
    try {
      await login(anchorAdmin, 'admin');
      const anchored = anchorAdmin.waitForResponse(
        (r) => r.url().endsWith('/anchors/run') && r.status() === 200,
      );
      await anchorAdmin
        .getByRole('button', { name: 'Run anchoring now' })
        .click();
      await anchored;
      await expect(
        anchorAdmin.getByText('Private record anchors'),
      ).toBeVisible();
    } finally {
      await anchorAdmin.close();
    }
    await review
      .getByRole('button', { name: 'Check doctor signature' })
      .click();
    await expect(review.getByText(/Signature valid · VERIFIED/)).toBeVisible();
    await review
      .getByRole('button', { name: 'Verify document integrity' })
      .click();
    await expect(
      review.locator('.doc-detail').getByText('VERIFIED', { exact: true }),
    ).toBeVisible();
    await quality(doctor, 'signed-proof');
    await review.getByRole('button', { name: 'Complete visit' }).click();
    await expect(review).toHaveCount(0);
    await doctor.getByRole('button', { name: 'Closed', exact: true }).click();
    await expect(row.getByText('COMPLETED', { exact: true })).toBeVisible();
    await patient.goto(exchangeUrl);
    await expect(
      patient.getByText('Reviewed product K', { exact: true }),
    ).toBeVisible();
    await expect(
      patient.getByText('Synthetic assessment', { exact: true }),
    ).toBeVisible();
    await quality(patient, 'exchange');
    const download = patient.waitForEvent('download');
    await patient.getByRole('button', { name: 'Download FHIR R4' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('demo-visit.fhir.json');
    const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
    expect(data.resourceType).toBe('Bundle');
    expect(data.entry[0].resource.identifier[0].value).toBe(sandbox);
    expect(data.entry[1].resource.status).toBe('finished');
    for (const value of [
      '17 days',
      'Demo product K',
      'Reviewed product K',
      'Synthetic assessment',
      'Synthetic follow-up',
    ])
      expect(JSON.stringify(data)).toContain(value);
    expect(JSON.stringify(data)).not.toMatch(
      /GM-016|Synthetic staff review|Fictional corrected value/,
    );
  } finally {
    await Promise.all([
      patient.close(),
      nurse.close(),
      doctor.close(),
      earlier.close(),
    ]);
  }
});

test('Simple Mode: QR, immediate chest alert, nurse actions, live summary, anchored form and completion', async ({
  browser,
}) => {
  const patient = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const doctor = await browser.newPage({
    viewport: { width: 1280, height: 975 },
  });
  const nurse = await browser.newPage({
    viewport: { width: 1024, height: 820 },
  });
  const admin = await browser.newPage();
  const click = (p: Page, name: string | RegExp) =>
    p.getByRole('button', { name, exact: typeof name === 'string' }).click();
  let updates = 0;
  nurse.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      if (String(payload).includes('"queue:update"')) updates++;
    }),
  );
  try {
    await login(doctor, 'doctor.gm', false);
    await login(nurse, 'nurse.gm', false);
    await login(admin, 'admin');
    await click(nurse, 'Enable sound');
    const departments = await (
      await admin.request.get('/api/me/departments')
    ).json();
    const dept = departments.find((d: { code: string }) => d.code === 'GM');
    const poster = await (
      await admin.request.get(`/api/departments/${dept.id}/poster`)
    ).json();
    await patient.goto(new URL(poster.url).pathname);
    await click(patient, 'English');
    await patient.getByLabel('What is your name?').fill('Demo Arun');
    await click(patient, 'Continue');
    await patient.getByLabel('How old are you?').fill('32');
    await click(patient, 'Continue');
    await click(patient, 'I agree');
    await expect(patient.getByText('Chest pain now?')).toBeVisible();
    await patient.screenshot({
      path: 'test-results/screens/simple-screening.png',
    });
    const beforeAnswer = updates;
    await click(patient, 'Yes');
    await expect(
      patient.getByText(/Please tell hospital staff now. Do not wait\./),
    ).toBeVisible();
    await expect(patient.getByText('Sudden face drooping?')).toBeVisible();
    await patient.screenshot({
      path: 'test-results/screens/simple-warning.png',
    });
    const number = (await patient.locator('.opMeta').innerText()).match(
      /GM-\d+/,
    )![0];
    const alert = nurse.locator('.opPanel').filter({ hasText: number });
    await expect(alert).toContainText('Chest pain now? Yes', {
      timeout: 10000,
    });
    expect(updates).toBeGreaterThan(beforeAnswer);
    await patient.reload();
    await expect(patient.getByText('Sudden face drooping?')).toBeVisible();
    await expect(
      patient.getByText(/Please tell hospital staff now/),
    ).toBeVisible();
    await nurse.screenshot({ path: 'test-results/screens/simple-nurse.png' });
    await click(doctor, new RegExp(number));
    await expect(doctor.getByText('Form in progress')).toBeVisible();
    await expect(doctor.getByText('Demo Arun · 32 years')).toBeVisible();
    await click(nurse, /Acknowledge/);
    await expect(alert).toContainText('Acknowledged');
    await click(nurse, 'Record vitals');
    await alert.getByLabel('Pulse', { exact: true }).fill('82');
    await click(nurse, 'Save vitals');
    await expect(doctor.getByText('82 bpm')).toBeVisible({ timeout: 10000 });
    if (await alert.getByRole('button', { name: /Move ahead/ }).isEnabled()) {
      await click(nurse, /Move ahead/);
      await alert
        .getByLabel('Reason for moving ahead')
        .fill('Synthetic nurse review');
      await click(nurse, 'Confirm move');
      await expect(
        alert.getByRole('button', { name: /Move ahead/ }),
      ).toBeDisabled();
    }
    for (let i = 0; i < 4; i++) await click(patient, 'No');
    await click(patient, 'Tell us how you feel');
    await patient.screenshot({
      path: 'test-results/screens/simple-problem.png',
      fullPage: true,
    });
    await click(patient, 'Body pain');
    await click(patient, 'Chest');
    await click(patient, '7');
    await click(patient, 'Today');
    await click(patient, 'Skip');
    await patient.getByLabel('Type your answer').fill('Demo allergy A');
    await click(patient, 'Continue');
    await click(patient, 'Submit form');
    await expect(patient.getByText(/Answers shared/)).toBeVisible();
    await expect(patient.locator('.opStats b').first()).toHaveText('0', {
      timeout: 10000,
    });
    await patient.screenshot({
      path: 'test-results/screens/simple-patient.png',
      style: '.opTicket img { filter:blur(7px) }',
      fullPage: true,
    });
    await expect(doctor.getByText(/Demo allergy A/)).toBeVisible({
      timeout: 10000,
    });
    await expect(doctor.getByText('Body pain')).toBeVisible();
    const anchored = admin.waitForResponse(
      (r) => r.url().endsWith('/anchors/run') && r.status() === 200,
    );
    await click(admin, 'Run anchoring now');
    await anchored;
    await expect(doctor.getByText('Record protected')).toBeVisible({
      timeout: 12000,
    });
    await click(doctor, 'Verify');
    await expect(doctor.getByText('Unchanged')).toBeVisible();
    await doctor.screenshot({
      path: 'test-results/screens/simple-doctor.png',
      fullPage: true,
    });
    for (const page of [doctor, nurse, patient]) {
      const original = page.viewportSize()!;
      for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
          `${page.url()} at ${width}`,
        ).toBeLessThanOrEqual(0);
      }
      await page.setViewportSize(original);
    }
    await click(doctor, 'Call next');
    await expect(doctor.locator('.opMeta')).toContainText(`${number} · CALLED`);
    await click(doctor, /Start/);
    await expect(doctor.locator('.opMeta')).toContainText('IN CONSULTATION');
    await click(doctor, /Complete/);
    await expect(alert).toHaveCount(0, { timeout: 10000 });
    await expect(patient.getByText('COMPLETED')).toBeVisible({
      timeout: 10000,
    });
  } finally {
    await Promise.all([
      doctor.close(),
      nurse.close(),
      patient.close(),
      admin.close(),
    ]);
  }
});
test('kiosk resets a queue-only visit without saving an identity or a QR', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/kiosk');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('English').click();
  await button('General Medicine').click();
  await page.getByLabel('What is your name?').fill('Kiosk example');
  await button('Continue').click();
  await page.getByLabel('How old are you?').fill('29');
  await button('Continue').click();
  await button('Ticket only · Do not share').click();
  await expect(page.getByAltText('Ticket QR')).toBeVisible();
  await expect(page.locator('.opStats b').last()).toHaveText(
    /^(< 5|≈ \d+|\d+–[1-9]\d*) min$/,
  );
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await page.clock.fastForward(46000);
  await expect(button('English')).toBeVisible();
  await expect(page.getByAltText('Ticket QR')).toHaveCount(0);
  await button('English').click();
  await button('General Medicine').click();
  await expect(page.getByLabel('What is your name?')).toHaveValue('');
});

async function uploadScan(patient: Page) {
  const sample = ['public/demo-files', 'apps/web/public/demo-files']
    .map((path) => resolve(process.cwd(), path, 'lab.png'))
    .find((path) => existsSync(path))!;
  await patient.getByRole('link', { name: /Private scans/ }).click();
  await patient.getByLabel('Document type').selectOption('Lab report');
  await patient.setInputFiles('input[name="file"]', sample);
  await patient.getByRole('button', { name: 'Save scan' }).click();
  await expect(
    patient.getByRole('heading', { name: 'Saved scans' }),
  ).toBeVisible();
  await patient.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(patient.getByAltText('Lab report scan preview')).toBeVisible();
  await patient
    .getByRole('button', { name: 'Read text from this scan' })
    .click();
  await expect(patient.getByText(/AI Extracted/)).toBeVisible();
  await expect(patient.getByText(/Unverified/)).toBeVisible();
  await expect(patient.getByText(/Doctor Verified/)).toHaveCount(0);
  await quality(patient, 'documents');
}
async function reviewScan(doctor: Page) {
  const review = doctor.locator('.doc-attach');
  await review.getByText('Scans & documents').click();
  await expect(review.getByText(/Lab report/)).toBeVisible();
  await review.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(review.getByText(/Unverified/)).toBeVisible();
  await review
    .locator('.doc-review input')
    .first()
    .fill('Fictional corrected value');
  await review.locator('.doc-review button').first().click();
  await expect(review.getByText(/✓ Doctor Verified/)).toBeVisible();
  await quality(doctor, 'document-review');
}
