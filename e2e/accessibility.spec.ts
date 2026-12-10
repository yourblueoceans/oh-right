/** Automated accessibility check (WCAG 2.1 AA rules from axe) on the main screens, light and dark. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function axe(page: Page, label: string) {
  // Check the settled screen, not a frame in the middle of an entrance animation.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || (a.effect?.getTiming().duration as number) > 3000),
  );
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const summary = r.violations.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`);
  expect(summary, summary.join('\n')).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`main screens pass axe (${colorScheme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.getByTestId('start')).toBeVisible();
    await axe(page, 'welcome');
    await page.getByTestId('start').click();
    await axe(page, 'consent');
    await page.getByRole('checkbox').check();
    await page.getByTestId('name-input').fill('Mom');
    await page.getByTestId('create-group').click();
    await page.getByTestId('child-name').fill('Mia');
    await axe(page, 'setup-child');
    await page.getByTestId('child-save').click();
    await page.getByTestId('med-name').fill('Amoxicillin');
    await page.getByTestId('med-kind-other').click();
    await page.getByTestId('med-amount').fill('250');
    await page.getByTestId('med-unit').selectOption('mg');
    await page.getByTestId('med-schedule-scheduled').check();
    await page.getByTestId('med-interval').fill('8');
    await axe(page, 'setup-med');
    await page.getByTestId('med-save').click();
    await page.getByTestId('save-later').click();
    await page.getByTestId('med-card-Amoxicillin').getByTestId('log-dose').click();
    await page.getByTestId('mark-given').click();
    await expect(page.getByTestId('timeline-item')).toHaveCount(1);
    await axe(page, 'home');
    await page.getByTestId('med-card-Amoxicillin').getByTestId('log-dose').click();
    await expect(page.getByTestId('notices')).toBeVisible();
    await axe(page, 'confirm');
    await page.getByTestId('not-now').click();
    await page.getByTestId('med-card-Amoxicillin').getByTestId('med-details').click();
    await expect(page.getByTestId('med-sheet')).toBeVisible();
    await axe(page, 'details');
    await page.getByTestId('edit-med').click();
    await axe(page, 'edit');
    await page.getByTestId('med-amount').fill('500');
    await page.getByTestId('med-save').click();
    await axe(page, 'edit-check');
    await page.getByTestId('confirm-plan-change').click();
    await expect(page.getByTestId('plan-changed')).toBeVisible();
    await axe(page, 'home-changed');
    await page.getByTestId('tab-history').click();
    await expect(page.getByTestId('stat-doses')).toHaveText('1');
    await axe(page, 'report');
    await page.getByTestId('tab-today').click();
    await page.getByTestId('tab-team').click();
    await axe(page, 'settings');
    await ctx.close();
  });
}
