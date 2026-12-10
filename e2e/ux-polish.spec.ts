/** Every card carries a picture of its kind; the "now" panel points to its card. */
import { expect, test } from '@playwright/test';

test('a medicine saved as "something else" still shows a picture; the now panel jumps to its card', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Sam');
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill('Mia');
  await page.getByTestId('child-save').click();
  // Saved with "Choose a unit": no kind, unit tablet.
  await page.getByTestId('med-schedule-scheduled').check({ force: true });
  await page.getByTestId('med-name').fill('Zinc');
  await page.getByTestId('med-kind-other').click();
  await page.getByTestId('med-amount').fill('2');
  await page.getByTestId('med-unit').selectOption('tablet');
  await page.getByTestId('med-interval').fill('8');
  await page.getByTestId('med-save').click();
  await page.getByTestId('save-later').click();
  await page.getByTestId('tab-medicines').click();
  await page.getByTestId('add-med').click();
  await page.getByTestId('med-schedule-scheduled').check({ force: true });
  await page.getByTestId('med-name').fill('Amoxicillin');
  await page.getByTestId('med-kind-liquid').check({ force: true });
  await page.getByTestId('med-amount').fill('5');
  await page.getByTestId('med-interval').fill('8');
  await page.getByTestId('med-save').click();
  await page.getByTestId('tab-today').click();

  const zinc = page.getByTestId('med-card-Zinc');
  await expect(zinc.locator('.med-ic .ic-tablet')).toBeVisible();

  await zinc.getByTestId('log-dose').click();
  await page.getByTestId('mark-given').click();
  // The line from the last dose to the plan time is there, just started.
  await expect(zinc.getByTestId('gap-track')).toBeVisible();

  await page.getByTestId('now-jump').click();
  await expect(zinc).toHaveClass(/\bhere\b/);
  await expect(zinc.getByTestId('log-dose')).toBeFocused();
});

test('with two children, a jump to a folded child opens that child first', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Sam');
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill('Mia');
  await page.getByTestId('child-save').click();
  await page.getByTestId('med-schedule-scheduled').check({ force: true });
  await page.getByTestId('med-name').fill('Zinc');
  await page.getByTestId('med-kind-tablet').check({ force: true });
  await page.getByTestId('med-amount').fill('1');
  await page.getByTestId('med-interval').fill('8');
  await page.getByTestId('med-save').click();
  await page.getByTestId('save-later').click();
  await page.getByTestId('tab-medicines').click();
  await page.getByRole('button', { name: 'Add a child' }).click();
  await page.getByPlaceholder("Child's name").fill('Leo');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByTestId('add-med').click();
  await page.locator('[data-testid=med-form] select').first().selectOption({ label: 'Leo' });
  await page.getByTestId('med-schedule-scheduled').check({ force: true });
  await page.getByTestId('med-name').fill('Amoxicillin');
  await page.getByTestId('med-kind-liquid').check({ force: true });
  await page.getByTestId('med-amount').fill('5');
  await page.getByTestId('med-interval').fill('8');
  await page.getByTestId('med-save').click();
  await page.getByTestId('tab-today').click();

  const zinc = page.getByTestId('med-card-Zinc');
  await zinc.getByTestId('log-dose').click();
  await page.getByTestId('mark-given').click();
  await page.getByTestId('confirm').waitFor({ state: 'detached' });
  // Fold Mia's list, then point to her medicine from the now panel.
  await page.getByTestId('child-head').first().click();
  await expect(zinc).toBeHidden();
  await page.getByTestId('now-jump').click();
  await expect(zinc).toBeVisible();
  await expect(zinc.getByTestId('log-dose')).toBeFocused();
});

test('opening the app fills every card line, with several medicines too', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Sam');
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill('Mia');
  await page.getByTestId('child-save').click();
  for (const [i, name] of ['Zinc', 'Amoxicillin'].entries()) {
    if (i) {
      await page.getByTestId('tab-medicines').click();
      await page.getByTestId('add-med').click();
    }
    await page.getByTestId('med-schedule-scheduled').check({ force: true });
    await page.getByTestId('med-name').fill(name);
    await page.getByTestId('med-kind-liquid').check({ force: true });
    await page.getByTestId('med-amount').fill('5');
    await page.getByTestId('med-interval').fill('8');
    await page.getByTestId('med-save').click();
    if (!i) await page.getByTestId('save-later').click();
  }
  await page.getByTestId('tab-today').click();
  await page.getByTestId('med-card-Zinc').getByTestId('log-dose').click();
  await page.getByTestId('mark-given').click();
  await page.reload();
  const fill = page.getByTestId('med-card-Zinc').locator('.gap-fill');
  // Just logged, so the line is still near empty: check it is there and that it animates in.
  await expect(fill).toBeAttached();
  const anim = await fill.evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe('gap-grow');
});
