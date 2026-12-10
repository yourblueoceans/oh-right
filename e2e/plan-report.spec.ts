/** Editing a medicine from its card, "New" marks, calendar reminders and the history report. */
import { readFileSync } from 'node:fs';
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

test('a dose change is read back before saving, and the other phone sees what changed', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await card(mom).getByTestId('med-details').click();
  await mom.getByTestId('edit-med').click();
  await mom.getByTestId('med-amount').fill('500');
  await mom.getByTestId('med-save').click();
  await expect(mom.getByTestId('plan-diff')).toContainText('250 mg');
  await expect(mom.getByTestId('plan-diff')).toContainText('500 mg');
  // Back keeps what was typed.
  await mom.getByRole('button', { name: 'Back' }).click();
  await expect(mom.getByTestId('med-amount')).toHaveValue('500');
  await mom.getByTestId('med-save').click();
  await mom.getByTestId('confirm-plan-change').click();
  await expect(card(mom).locator('.label-dose')).toHaveText('500 mg');
  await expect(card(dad).getByTestId('plan-changed')).toContainText('Plan changed by Mom', { timeout: 3000 });
  await expect(card(dad).getByTestId('plan-changed')).toContainText('250 mg');
  await expect(card(mom).getByTestId('plan-changed')).toContainText('Plan changed by You');
  // The sticker / button now fills the new dose.
  await card(dad).getByTestId('log-dose').click();
  await expect(dad.getByTestId('confirm-title')).toContainText('500 mg');
  // Missed the toast's Undo? The card's own Change back puts the old plan back, and says who did.
  await card(mom).getByTestId('plan-change-back').click();
  await expect(card(mom).locator('.label-dose')).toHaveText('250 mg', { timeout: 3000 });
  await expect(card(dad).locator('.label-dose')).toHaveText('250 mg', { timeout: 3000 });
  await expect(card(dad).getByTestId('plan-changed')).toContainText('Plan changed by Mom');
});

test('saving with no plan change needs no read-back', async ({ browser }) => {
  const { mom } = await setUp(browser);
  await card(mom).getByTestId('med-details').click();
  await mom.getByTestId('edit-med').click();
  await mom.getByTestId('med-save').click();
  await expect(mom.getByTestId('edit-sheet')).toHaveCount(0);
  await expect(card(mom).getByTestId('plan-changed')).toHaveCount(0);
});

test('a dose given by the other caregiver since your last look is marked New', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await expect(card(mom).getByTestId('new-tag')).toHaveCount(0);
  // Mom opened the app before Dad's dose, so it is new to her.
  await give(dad);
  await expect(card(mom).getByTestId('new-tag')).toBeVisible({ timeout: 3000 });
  await expect(card(mom)).toHaveAttribute('data-new', 'true');
  // Your own doses are never "New" to you.
  await expect(card(dad).getByTestId('new-tag')).toHaveCount(0);
});

test('"Remind me" gives a calendar file with an alarm at the plan time', async ({ browser }) => {
  const { mom } = await setUp(browser);
  // The reminder lives with the plan, in the medicine's details.
  await card(mom).getByTestId('med-details').click();
  await expect(mom.getByTestId('remind-me')).toHaveCount(0); // nothing given yet
  await mom.getByTestId('details-close').click();
  await give(mom);
  await card(mom).getByTestId('med-details').click();
  const [download] = await Promise.all([mom.waitForEvent('download'), mom.getByTestId('remind-me').click()]);
  expect(download.suggestedFilename()).toBe('oh-right-reminder.ics');
  const text = readFileSync((await download.path())!, 'utf8');
  expect(text).toContain('BEGIN:VALARM');
  expect(text).toContain('SUMMARY:Plan time: Amoxicillin for Mia');
});

test('the report counts doses per medicine and lists every record', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await give(mom);
  await give(dad);
  await expect(mom.getByTestId('timeline-item')).toHaveCount(2, { timeout: 3000 });
  await mom.getByTestId('tab-history').click();
  const rep = mom.getByTestId('report-med-Amoxicillin');
  await expect(rep.getByTestId('stat-doses')).toHaveText('2');
  await expect(rep.getByTestId('stat-gaps')).toHaveText('0');
  await expect(rep).toContainText('Mom 1');
  await expect(rep).toContainText('Dad 1');
  await expect(mom.getByTestId('report-row')).toHaveCount(2);
  await mom.getByTestId('range-30').click();
  await expect(mom.getByTestId('report-row')).toHaveCount(2);
  await expect(mom.getByTestId('report')).toContainText('Not a medical record');
});

test('changing only "how to give" is read back and shown to the other phone', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await card(mom).getByTestId('med-details').click();
  await mom.getByTestId('edit-med').click();
  await mom.getByTestId('med-schedule-as_needed').check();
  await mom.getByTestId('med-save').click();
  await expect(mom.getByTestId('plan-diff')).toContainText('only when needed');
  await mom.getByTestId('confirm-plan-change').click();
  await expect(card(dad).getByTestId('plan-changed')).toContainText('at set times', { timeout: 3000 });
});

test('the report follows live changes and survives a refresh', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await give(mom);
  await give(dad);
  await mom.getByTestId('tab-history').click();
  await expect(mom.getByTestId('stat-doses')).toHaveText('2');
  // Dad undoes his record after Mom's report loaded.
  await dad.getByTestId('timeline-item').first().click();
  await dad.getByTestId('timeline-item').first().getByTestId('undo-item').click();
  await expect(mom.getByTestId('stat-doses')).toHaveText('1', { timeout: 3000 });
  await expect(mom.locator('[data-testid="report-row"][data-status="undone"]')).toHaveCount(1);
  // Missed the toast? From History a manager can put it back, and undo it again.
  await mom.getByTestId('report-restore').click();
  await expect(mom.getByTestId('stat-doses')).toHaveText('2', { timeout: 3000 });
  await expect(mom.locator('[data-testid="report-row"][data-status="undone"]')).toHaveCount(0);
  await mom.getByTestId('report-undo').first().click();
  await expect(mom.getByTestId('stat-doses')).toHaveText('1', { timeout: 3000 });
  // Opening /report directly (e.g. a refresh) still picks the child.
  await mom.reload();
  await expect(mom.getByTestId('report-med-Amoxicillin').getByTestId('stat-doses')).toHaveText('1');
});
