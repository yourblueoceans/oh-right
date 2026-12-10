/** Motion is there to tell you something, and goes away when the phone asks for less motion. */
import { expect, test, type Browser, type Page } from '@playwright/test';

async function setUp(browser: Browser, reducedMotion: 'reduce' | 'no-preference') {
  const mom = await (await browser.newContext({ reducedMotion })).newPage();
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
  const dad = await (await browser.newContext({ reducedMotion })).newPage();
  await dad.goto(new URL(link).pathname);
  await dad.getByRole('checkbox').check();
  await dad.getByTestId('name-input').fill('Dad');
  await dad.getByTestId('join').click();
  await expect(dad.getByTestId('med-card-Amoxicillin')).toBeVisible();
  return { mom, dad };
}

async function give(page: Page) {
  await page.getByTestId('med-card-Amoxicillin').getByTestId('log-dose').click();
  await page.getByTestId('mark-given').click();
}

test('a record from the other phone glows on arrival; yours shows a check', async ({ browser }) => {
  const { mom, dad } = await setUp(browser, 'no-preference');
  await give(mom);
  await expect(mom.getByTestId('med-card-Amoxicillin').locator('.done-mark')).toBeVisible();
  await expect(dad.locator('.tl-remote-new')).toHaveCount(1, { timeout: 3000 });
  await expect(dad.locator('.tl-remote-new')).toContainText('Amoxicillin 250 mg · Mom');
  // Mom's own phone doesn't glow it as "from someone else".
  await expect(mom.locator('.tl-remote-new')).toHaveCount(0);
});

test('with Reduce Motion on, nothing animates', async ({ browser }) => {
  const { mom, dad } = await setUp(browser, 'reduce');
  await give(mom);
  await expect(dad.getByTestId('timeline-item')).toHaveCount(1, { timeout: 3000 });
  for (const p of [mom, dad]) {
    const running = await p.evaluate(() => document.getAnimations().length);
    expect(running).toBe(0);
  }
});

test('Undo lasts 10 seconds even when records keep arriving', async ({ browser }) => {
  const { mom, dad } = await setUp(browser, 'no-preference');
  await give(mom);
  const t0 = Date.now();
  await expect(mom.getByTestId('toast')).toBeVisible();
  await mom.waitForTimeout(6000);
  await give(dad); // arrives on Mom's phone and re-renders it
  await expect(mom.getByTestId('timeline-item')).toHaveCount(2, { timeout: 3000 });
  await expect(mom.getByTestId('toast').getByRole('button', { name: 'Undo' })).toHaveCount(0, { timeout: 11_000 - (Date.now() - t0) });
  expect(Date.now() - t0).toBeLessThan(11_000);
});

test('a new toast that replaces one mid-exit keeps its own Undo window', async ({ browser }) => {
  const { mom } = await setUp(browser, 'no-preference');
  await give(mom);
  await expect(mom.getByTestId('toast')).toBeVisible();
  await mom.getByTestId('med-card-Amoxicillin').getByTestId('log-dose').click();
  // Record again the moment the first toast starts its 240 ms exit.
  await mom.evaluate(() => {
    const obs = new MutationObserver(() => {
      if (!document.querySelector('[data-testid=toast][data-state=closing]')) return;
      obs.disconnect();
      document.querySelector<HTMLButtonElement>('[data-testid=mark-given]')!.click();
    });
    obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-state'] });
  });
  await expect(mom.getByTestId('confirm')).toHaveCount(0, { timeout: 12_000 });
  await mom.waitForTimeout(1000);
  await expect(mom.getByTestId('toast').getByRole('button', { name: 'Undo' })).toBeVisible();
});

test('opening the app plays the read-back only on a card with a dose you have not seen', async ({ browser }) => {
  const { mom, dad } = await setUp(browser, 'no-preference');
  // Nothing new: the screen stays still.
  await mom.reload();
  await expect(mom.getByTestId('med-card-Amoxicillin')).toBeVisible();
  await expect(mom.locator('.label.look')).toHaveCount(0);
  await expect(mom.locator('.look-title')).toHaveCount(0);
  // Dad gives a dose while Mom's app is closed; when she opens it, that card reads itself back.
  const ctx = mom.context();
  await mom.close();
  await give(dad);
  await expect(dad.getByTestId('timeline-item')).toHaveCount(1);
  const again = await ctx.newPage();
  await again.goto('/home');
  await expect(again.getByTestId('med-card-Amoxicillin')).toHaveAttribute('data-new', 'true', { timeout: 5000 });
  await expect(again.getByTestId('med-card-Amoxicillin')).toHaveClass(/\blook\b/);
});

test('a count that goes up rolls only its changed digit, and the record lands in its card', async ({ browser }) => {
  const { mom, dad } = await setUp(browser, 'no-preference');
  const count = dad.getByTestId('med-card-Amoxicillin').getByTestId('today-count');
  await give(mom);
  await expect(count).toHaveText('1 today', { timeout: 3000 });
  await give(mom);
  await expect(count).toHaveText('2 today', { timeout: 3000 });
  // Only the "2" rolled in; the words are plain text and read the same as before.
  await expect(count.locator('.roll-in')).toHaveText('2');
  // On Mom's phone the sheet is gone and the card shows her dose.
  await expect(mom.getByTestId('confirm')).toHaveCount(0);
  await expect(mom.getByTestId('med-card-Amoxicillin').getByTestId('card-last')).toContainText('Mom');
});
