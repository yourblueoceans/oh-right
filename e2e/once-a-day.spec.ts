/**
 * Once a day (tester 12-10): a daily medicine answers "given today?" and goes by the clock, so a
 * dose a little earlier than yesterday's never reads as "too soon".
 */
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const SHOTS = process.env.SHOTS_DIR;

for (const scheme of ['light', 'dark'] as const) {
  test(`a once-a-day medicine shows given today and the next time (${scheme})`, async ({ browser }) => {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme })).newPage();
    await page.goto('/');
    await page.getByTestId('start').click();
    await page.getByRole('checkbox').check();
    await page.getByTestId('name-input').fill('Sam');
    await page.getByTestId('create-group').click();
    await page.getByTestId('child-name').fill('Mia');
    await page.getByTestId('child-save').click();

    await page.getByTestId('med-schedule-scheduled').check({ force: true });
    await page.getByTestId('med-name').fill('Zyrtec');
    await page.getByTestId('med-kind-liquid').check({ force: true });
    await page.getByTestId('med-amount').fill('5');
    await page.getByTestId('med-often-daily').check({ force: true });
    // Hours apart and a 24-hour count don't apply to once a day.
    await expect(page.getByTestId('med-interval')).toHaveCount(0);
    await page.getByTestId('med-save').click();
    await expect(page.locator('.error')).toHaveText('Enter the time it is given each day.');
    await page.getByTestId('med-daily-at').fill('08:00');
    await page.getByTestId('med-save').click();
    await page.getByTestId('save-later').click();

    const card = page.getByTestId('med-card-Zyrtec');
    await card.getByTestId('log-dose').click();
    await page.getByTestId('mark-given').click();
    await expect(card.getByTestId('today-count')).toHaveText('Given today');
    await expect(card.getByTestId('card-plan')).toContainText('Next Tomorrow 8:00 AM');

    // A second one today is said as a fact, softly.
    await card.getByTestId('log-dose').click();
    await expect(page.getByTestId('notices')).toContainText('Your plan: once a day at 8:00 AM.');
    await page.getByTestId('not-now').click();

    await card.getByTestId('med-details').click();
    await expect(page.getByTestId('details-plan')).toHaveText('Once a day, 8:00 AM');
    await expect(page.getByTestId('remind-me')).toHaveText('Remind me daily at 8:00 AM');
    await page.getByTestId('details-close').click();

    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/390-${scheme}-today-once-a-day.png` });
    }
  });
}
