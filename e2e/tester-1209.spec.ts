import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Sam');
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill('Mia');
  await page.getByTestId('child-save').click();
  await page.getByTestId('med-schedule-scheduled').check({ force: true });
  await page.getByTestId('med-name').fill('Amoxicillin');
  await page.getByTestId('med-kind-liquid').check({ force: true });
  await page.getByTestId('med-amount').fill('5');
  await page.getByTestId('med-interval').fill('8');
  await page.getByTestId('med-save').click();
  await page.getByTestId('save-later').click();
}

test('an emergency medicine counts down how many are left, and says when it expires', async ({ page }) => {
  await start(page);
  await page.getByTestId('tab-medicines').click();
  await page.getByTestId('add-med').click();
  await page.getByTestId('med-name').fill('EpiPen Jr');
  await page.getByTestId('med-kind-injector').click();
  await page.getByTestId('med-expires').fill('2099-03');
  await page.getByTestId('med-place').fill('School');
  await page.getByTestId('med-on-hand').fill('2');
  await page.getByTestId('med-amount').fill('1');
  await page.getByTestId('med-save').click();
  await expect(page.getByTestId('medicines-left')).toHaveText('2 left');
  await page.getByTestId('tab-today').click();
  const card = page.getByTestId('med-card-EpiPen Jr');
  await expect(card.getByTestId('card-ready')).toHaveText('Expires Mar 2099');
  await expect(card.getByTestId('card-left')).toHaveText('2 left');
  await card.getByTestId('log-dose').click();
  await page.getByTestId('mark-given').click();
  await page.getByTestId('confirm').waitFor({ state: 'detached' });
  // One used: one left, in amber so someone sends another.
  await expect(card.getByTestId('card-left')).toHaveText('1 left');
  await expect(card.getByTestId('card-left')).toHaveClass(/left-low/);
  // Editing shows what's left now, not the first count.
  await card.getByTestId('med-details').click();
  await expect(page.getByTestId('details-left')).toHaveText('1 left');
  // A refill back to the first number starts a fresh count: the old use no longer counts.
  await page.getByTestId('edit-med').click();
  await expect(page.getByTestId('med-on-hand')).toHaveValue('1');
  await page.getByTestId('med-on-hand').fill('2');
  await page.getByTestId('med-save').click();
  await expect(card.getByTestId('card-left')).toHaveText('2 left');
});

test('a different amount than the saved dose is called out on the card and in the list', async ({ page }) => {
  await start(page);
  const card = page.getByTestId('med-card-Amoxicillin');
  await card.getByTestId('log-dose').click();
  await page.getByTestId('change-dose').click();
  await page.getByTestId('dose-input').fill('7.5');
  await page.getByTestId('mark-given').click();
  await page.getByTestId('confirm').waitFor({ state: 'detached' });
  await expect(card.getByTestId('card-dose-diff')).toContainText('7.5 mL');
  await expect(page.locator('.tl-dose-diff')).toHaveText('7.5 mL');
});

test('a feedback draft stays while you look at another tab', async ({ page }) => {
  await start(page);
  await page.getByTestId('tab-team').click();
  await page.getByTestId('feedback-text').fill('The plan line is');
  await page.getByTestId('tab-today').click();
  await page.getByTestId('tab-team').click();
  await expect(page.getByTestId('feedback-text')).toHaveValue('The plan line is');
});
