import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('the privacy pages open from the first screen, before sign-up', async ({ page }) => {
  await page.goto('/');
  const links = page.getByTestId('policy-links');
  await expect(links.getByRole('link', { name: 'Privacy policy' })).toBeVisible();
  await links.getByRole('link', { name: 'Consumer health data policy' }).click();
  await expect(page).toHaveURL(/\/health-data$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consumer health data policy');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByTestId('start')).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`privacy pages pass axe and fit 320px (${colorScheme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, colorScheme });
    const page = await ctx.newPage();
    for (const path of ['/privacy', '/health-data']) {
      await page.goto(path);
      await expect(page.locator('main.policy-page')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(r.violations.map((v) => v.id)).toEqual([]);
    }
    await ctx.close();
  });
}
