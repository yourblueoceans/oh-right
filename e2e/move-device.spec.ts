/** Moving to another browser keeps the same person, role and manager slot. */
import { expect, test } from '@playwright/test';

test('a manager moves to a new browser with a move link', async ({ browser }) => {
  const old = await (await browser.newContext()).newPage();
  await old.goto('/');
  await old.getByTestId('start').click();
  await old.getByRole('checkbox').check();
  await old.getByTestId('name-input').fill('Mom');
  await old.getByTestId('create-group').click();
  await old.getByTestId('child-name').fill('Mia');
  await old.getByTestId('child-save').click();
  await old.getByTestId('med-name').fill('Amoxicillin');
  await old.getByTestId('med-kind-other').click();
  await old.getByTestId('med-amount').fill('250');
  await old.getByTestId('med-unit').selectOption('mg');
  await old.getByTestId('med-schedule-scheduled').check();
  await old.getByTestId('med-save').click();
  await old.getByTestId('save-later').click();
  await old.getByTestId('med-card-Amoxicillin').getByTestId('log-dose').click();
  await old.getByTestId('mark-given').click();

  await old.getByTestId('tab-team').click();
  await old.getByTestId('make-move-link').click();
  const link = await old.getByTestId('move-link').inputValue();
  expect(link).toMatch(/\/move\/[a-z0-9]{20}$/);

  // Opening it in the same browser explains what to do instead.
  const same = await old.context().newPage();
  await same.goto(new URL(link).pathname);
  await expect(same.getByTestId('move-same')).toBeVisible();
  await same.close();

  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto(new URL(link).pathname);
  await expect(fresh.getByRole('heading', { name: 'Continue as Mom' })).toBeVisible();
  await fresh.getByRole('checkbox').check();
  await fresh.getByTestId('move').click();

  // Same group, same history, still a manager (managers see the invite link).
  await expect(fresh.getByTestId('med-card-Amoxicillin')).toBeVisible();
  await expect(fresh.getByTestId('timeline-item')).toHaveCount(1);
  await fresh.getByTestId('tab-team').click();
  await expect(fresh.getByTestId('manager-invite')).toBeVisible();

  // The old browser is signed out of the group.
  await expect(old.getByTestId('removed')).toBeVisible({ timeout: 5000 });

  // The link works once.
  const third = await (await browser.newContext()).newPage();
  await third.goto(new URL(link).pathname);
  await expect(third.getByTestId('move-invalid')).toBeVisible();
});
