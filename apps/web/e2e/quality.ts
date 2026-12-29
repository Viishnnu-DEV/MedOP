import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';
declare global {
  interface Window {
    axe: typeof axe;
  }
}
export async function quality(page: Page, label: string) {
  const original = page.viewportSize()!;
  await page.addScriptTag({ content: axe.source });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      colorScheme,
    );
    for (const width of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const excess = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      expect
        .soft(excess, `${label} ${colorScheme} ${width}`)
        .toBeLessThanOrEqual(0);
      if (['vitals', 'clinical-review', 'document-review'].includes(label)) {
        const dialogOverflow = await page
          .getByRole('dialog')
          .evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth);
        expect
          .soft(dialogOverflow, `${label} dialog ${colorScheme} ${width}`)
          .toBeLessThanOrEqual(0);
      }
    }
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
        },
      });
      return result.violations.map((v) => [
        v.id,
        v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
      ]);
    });
    if (violations.length)
      console.log(label, colorScheme, JSON.stringify(violations));
    expect.soft(violations, `${label} ${colorScheme}`).toEqual([]);
    const folder =
      process.env.OP_CAPTURE === '1'
        ? '../../docs/screens'
        : 'test-results/screens';
    const options = {
      path: `${folder}/${label}-${colorScheme}.png`,
      animations: 'disabled' as const,
      style: '.foil img{filter:blur(8px)}',
    };
    if (
      ['vitals', 'clinical-review', 'document-review', 'signed-proof'].includes(
        label,
      )
    ) {
      const dialog = page.getByRole('dialog');
      if (label === 'signed-proof')
        await dialog
          .getByText(/Signature valid · VERIFIED/)
          .evaluate((el) => el.scrollIntoView({ block: 'center' }));
      else if (label === 'document-review')
        await dialog
          .locator('.doc-detail')
          .evaluate((el) => el.scrollIntoView({ block: 'center' }));
      else await dialog.evaluate((el) => el.scrollTo(0, 0));
      await dialog.screenshot(options);
    } else if (label === 'analytics' || label === 'audit')
      await page
        .locator(label === 'analytics' ? '#insights' : '.verification')
        .screenshot(options);
    else await page.screenshot({ ...options, fullPage: true });
  }
  await page.setViewportSize(original);
}
