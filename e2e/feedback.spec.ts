import { test, expect } from '@playwright/test';

test('a tester can send feedback from Settings', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Sam');
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill('Mia');
  await page.getByTestId('child-save').click();
  await page.getByTestId('med-name').fill('Amoxicillin');
  await page.getByTestId('med-kind-other').click();
  await page.getByTestId('med-amount').fill('250');
  await page.getByTestId('med-unit').selectOption('mg');
  await page.getByTestId('med-schedule-scheduled').check();
  await page.getByTestId('med-interval').fill('8');
  await page.getByTestId('med-save').click();
  await page.getByTestId('save-later').click();
  await page.getByTestId('tab-team').click();

  const send = page.getByTestId('feedback-send');
  await expect(send).toBeDisabled();
  await page.getByTestId('feedback-text').fill("I couldn't find where to undo a dose.");
  await send.click();
  await expect(page.getByTestId('feedback-status')).toHaveText('Sent. Thank you.');
  await expect(page.getByTestId('feedback-text')).toHaveValue('');
});
