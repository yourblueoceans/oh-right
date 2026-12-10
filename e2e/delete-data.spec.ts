/** Delete my data, and a manager deleting the whole care team (privacy policy, "Your choices"). */
import { expect, test, type Browser } from '@playwright/test';

async function startTeam(browser: Browser) {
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
  await mom.getByTestId('med-card-Amoxicillin').getByTestId('log-dose').click();
  await mom.getByTestId('mark-given').click();
  await expect(mom.getByTestId('med-card-Amoxicillin').locator('.done-mark')).toBeVisible();
  return mom;
}

test('the only manager deletes their data: the team goes too, and the app starts fresh', async ({ browser }) => {
  const mom = await startTeam(browser);
  await mom.getByTestId('tab-team').click();
  await expect(mom.getByTestId('delete-team')).toHaveCount(0);
  mom.once('dialog', (d) => d.accept());
  await mom.getByTestId('delete-me').click();
  await expect(mom.getByTestId('start')).toBeVisible({ timeout: 15000 });
  await mom.reload();
  await expect(mom.getByTestId('start')).toBeVisible();
});

test('a manager deletes the care team; the other phone sees it gone', async ({ browser }) => {
  const mom = await startTeam(browser);
  await mom.getByTestId('tab-team').click();
  const link = await mom.getByTestId('manager-invite').inputValue();
  const dad = await (await browser.newContext()).newPage();
  await dad.goto(new URL(link).pathname);
  await dad.getByRole('checkbox').check();
  await dad.getByTestId('name-input').fill('Dad');
  await dad.getByTestId('join').click();
  await expect(dad.getByTestId('med-card-Amoxicillin')).toBeVisible();

  await expect(mom.getByTestId('delete-team')).toBeVisible();
  mom.once('dialog', (d) => d.dismiss());
  await mom.getByTestId('delete-team').click();
  await expect(mom.getByTestId('delete-team')).toBeVisible();

  mom.once('dialog', (d) => d.accept());
  await mom.getByTestId('delete-team').click();
  await expect(mom.getByTestId('start')).toBeVisible({ timeout: 15000 });
  await expect(dad.getByTestId('removed')).toBeVisible({ timeout: 10000 });
});
