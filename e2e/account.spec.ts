/** Save the account with an email, then open it on another phone: same name, same care team. */
import { expect, test } from '@playwright/test';

test('a saved account opens the same care team on another phone', async ({ browser }) => {
  const email = `sam${Date.now()}@example.com`;
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await a.getByTestId('start').click();
  await a.getByRole('checkbox').check();
  await a.getByTestId('name-input').fill('Sam');
  await a.getByTestId('create-group').click();
  await a.getByTestId('child-name').fill('Mia');
  await a.getByTestId('child-save').click();
  await a.getByTestId('med-name').fill('Amoxicillin');
  await a.getByTestId('med-kind-other').click();
  await a.getByTestId('med-amount').fill('250');
  await a.getByTestId('med-unit').selectOption('mg');
  await a.getByTestId('med-schedule-scheduled').check();
  await a.getByTestId('med-interval').fill('8');
  await a.getByTestId('med-save').click();
  await a.getByTestId('save-later').click();
  await expect(a.getByTestId('save-notice')).toBeVisible();
  await a.getByTestId('save-notice-open').click();

  await a.getByTestId('save-email-open').click();
  await a.getByTestId('save-email').fill(email);
  await a.getByTestId('save-password').fill('short');
  await expect(a.getByTestId('save-submit')).toBeDisabled();
  await a.getByTestId('save-password').fill('correct horse');
  await a.getByTestId('save-submit').click();
  await expect(a.getByTestId('account-saved')).toContainText(email);
  await a.getByTestId('tab-today').click();
  await expect(a.getByTestId('med-card-Amoxicillin')).toBeVisible();
  await expect(a.getByTestId('save-notice')).toHaveCount(0);

  const b = await (await browser.newContext()).newPage();
  await b.goto('/');
  await b.getByTestId('open-sign-in').click();
  await b.getByTestId('signin-email').fill(email);
  await b.getByTestId('signin-password').fill('wrong password');
  await b.getByTestId('signin-submit').click();
  await expect(b.getByRole('alert')).toContainText('wrong');
  await b.getByTestId('signin-password').fill('correct horse');
  await b.getByTestId('signin-submit').click();
  await expect(b.getByTestId('med-card-Amoxicillin')).toBeVisible({ timeout: 15000 });
  await b.getByTestId('tab-team').click();
  await expect(b.getByTestId('account-saved')).toContainText(email);
});

test('deleting a saved account asks for the password first, then the account is gone', async ({ browser }) => {
  const email = `pat${Date.now()}@example.com`;
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await a.getByTestId('start').click();
  await a.getByRole('checkbox').check();
  await a.getByTestId('name-input').fill('Pat');
  await a.getByTestId('create-group').click();
  await a.getByTestId('child-name').fill('Mia');
  await a.getByTestId('child-save').click();
  await a.getByTestId('med-name').fill('Zinc');
  await a.getByTestId('med-kind-other').click();
  await a.getByTestId('med-amount').fill('5');
  await a.getByTestId('med-unit').selectOption('mg');
  await a.getByTestId('med-schedule-scheduled').check();
  await a.getByTestId('med-interval').fill('8');
  await a.getByTestId('med-save').click();
  await a.getByTestId('save-email-open').click();
  await a.getByTestId('save-email').fill(email);
  await a.getByTestId('save-password').fill('correct horse');
  await a.getByTestId('save-submit').click();
  await expect(a.getByTestId('med-card-Zinc')).toBeVisible();

  await a.getByTestId('tab-team').click();
  // A saved account opens elsewhere by signing in, not with a move link.
  await expect(a.getByTestId('make-move-link')).toHaveCount(0);
  await expect(a.getByTestId('delete-me')).toBeDisabled();
  await a.getByTestId('delete-password').fill('wrong one');
  a.once('dialog', (d) => d.accept());
  await a.getByTestId('delete-me').click();
  await expect(a.locator('.error')).toContainText('wrong');
  await a.getByTestId('tab-today').click();
  await expect(a.getByTestId('med-card-Zinc')).toBeVisible();

  await a.getByTestId('tab-team').click();
  await a.getByTestId('delete-password').fill('correct horse');
  a.once('dialog', (d) => d.accept());
  await a.getByTestId('delete-me').click();
  await expect(a.getByTestId('start')).toBeVisible({ timeout: 15000 });

  await a.getByTestId('open-sign-in').click();
  await a.getByTestId('signin-email').fill(email);
  await a.getByTestId('signin-password').fill('correct horse');
  await a.getByTestId('signin-submit').click();
  await expect(a.getByRole('alert')).toBeVisible();
});
