/** "I forgot to log it": logging a dose for an earlier time, and moving a record's time afterwards. */
import { expect, test, type Browser, type Page } from '@playwright/test';

async function setUp(browser: Browser) {
  const mom = await (await browser.newContext()).newPage();
  await mom.goto('/');
  await mom.getByTestId('start').click();
  await mom.getByRole('checkbox').check();
  await mom.getByTestId('name-input').fill('Mom');
  await mom.getByTestId('create-group').click();
  await mom.getByTestId('child-name').fill('Mia');
  await mom.getByTestId('child-save').click();
  await mom.getByTestId('med-name').fill('Amoxicillin');
  await mom.getByTestId('med-kind-other').click();
  await mom.getByTestId('med-amount').fill('250');
  await mom.getByTestId('med-unit').selectOption('mg');
  await mom.getByTestId('med-schedule-scheduled').check();
  await mom.getByTestId('med-interval').fill('8');
  await mom.getByTestId('med-save').click();
  await mom.getByTestId('save-later').click();
  await mom.getByTestId('tab-team').click();
  const link = await mom.getByTestId('manager-invite').inputValue();
  await mom.getByTestId('tab-today').click();
  const dad = await (await browser.newContext()).newPage();
  await dad.goto(new URL(link).pathname);
  await dad.getByRole('checkbox').check();
  await dad.getByTestId('name-input').fill('Dad');
  await dad.getByTestId('join').click();
  await expect(dad.getByTestId('med-card-Amoxicillin')).toBeVisible();
  return { mom, dad };
}

const card = (p: Page) => p.getByTestId('med-card-Amoxicillin');
async function give(p: Page) {
  await card(p).getByTestId('log-dose').click();
  await p.getByTestId('mark-given').click();
}

const clockOf = (msAgo: number) =>
  new Date(Date.now() - msAgo).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

test('a dose can be logged for an earlier time, and both phones show that time', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await card(mom).getByTestId('log-dose').click();
  await expect(mom.getByTestId('confirm-when')).toContainText('Given now');
  await mom.getByTestId('change-time').click();
  await mom.getByTestId('when-ago-30').click();
  await expect(mom.getByTestId('when-read')).toContainText('30 min ago');
  const expected = clockOf(30 * 60_000);
  await mom.getByTestId('mark-given').click();
  await expect(mom.getByTestId('toast')).toContainText(`Recorded for ${expected}`);
  await expect(mom.getByTestId('timeline-item').first().locator('.tl-time')).toHaveText(expected);
  await expect(dad.getByTestId('timeline-item').first().locator('.tl-time')).toHaveText(expected, { timeout: 3000 });
});

test('a picked time outside the last 24 hours cannot be saved', async ({ browser }) => {
  const { mom } = await setUp(browser);
  await card(mom).getByTestId('log-dose').click();
  await mom.getByTestId('change-time').click();
  await mom.getByTestId('when-other').click();
  await mom.getByTestId('when-input').fill('2020-01-01T09:00');
  await expect(mom.getByTestId('when-read')).toHaveText('Pick a time in the last 24 hours.');
  await expect(mom.getByTestId('mark-given')).toBeDisabled();
});

test('a manager can move a record to its real time, and the other phone sees who and from when', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await card(mom).getByTestId('log-dose').click();
  await mom.getByTestId('mark-given').click();
  const was = (await mom.getByTestId('timeline-item').first().locator('.tl-time').textContent())!;
  const item = dad.getByTestId('timeline-item').first();
  await expect(item).toBeVisible({ timeout: 3000 });
  await expect(item.getByTestId('pending-tag')).toHaveCount(0);
  await item.click();
  await dad.getByTestId('change-time-item').click();
  await dad.getByTestId('when-ago-15').click();
  const to = clockOf(15 * 60_000);
  await dad.getByTestId('save-time').click();
  await expect(item.locator('.tl-time')).toHaveText(to);
  const momItem = mom.getByTestId('timeline-item').first();
  await expect(momItem.locator('.tl-time')).toHaveText(to, { timeout: 3000 });
  await expect(momItem.getByTestId('time-changed-by')).toHaveText(`Time changed by Dad, was ${was}`);
});
