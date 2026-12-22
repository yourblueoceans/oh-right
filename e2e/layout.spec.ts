/**
 * Layout guard for small phones and large text: nothing wider than the screen, the confirm
 * buttons always on screen, and the sheet works from the keyboard (Escape, focus back).
 * Uses deliberately long names, the kind that break layouts.
 */
import { test, expect, type Page } from '@playwright/test';

const LONG_ME = 'Grandma Josephine';
const LONG_CHILD = 'Alexandria Montgomery';
const LONG_MED = 'Amoxicillin-Clavulanate Potassium Suspension';

async function setTextScale(page: Page, k: number) {
  // Same effect as raising the browser's text size: the app's sizes are all relative to the root.
  await page.evaluate((k) => {
    document.documentElement.style.fontSize = `${106.25 * k}%`;
  }, k);
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/** History's range buttons: every label inside its own button, on one line, 48px to tap. */
async function rangeProblems(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid^="range-"]')].flatMap((b) => {
      const text = document.createRange();
      text.selectNodeContents(b);
      const t = text.getBoundingClientRect();
      const r = b.getBoundingClientRect();
      const out: string[] = [];
      if (t.left < r.left || t.right > r.right) out.push(`${b.textContent}: ${t.width.toFixed(0)}px label in a ${r.width.toFixed(0)}px button`);
      if (text.getClientRects().length > 1) out.push(`${b.textContent}: label split over lines`);
      if (r.height < 48) out.push(`${b.textContent}: ${r.height.toFixed(0)}px tall`);
      return out;
    }),
  );
}

async function onScreen(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  const vh = page.viewportSize()!.height;
  expect(box, testId).not.toBeNull();
  expect(box!.y, `${testId} top`).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height, `${testId} bottom`).toBeLessThanOrEqual(vh + 0.5);
}

test('small phones and large text: no sideways scroll, confirm buttons stay on screen', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill(LONG_ME);
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill(LONG_CHILD);
  await page.getByTestId('child-save').click();
  await page.getByTestId('med-name').fill(LONG_MED);
  await page.getByTestId('med-kind-liquid').click();
  await page.getByTestId('med-amount').fill('12.5');
  await page.getByTestId('med-schedule-scheduled').check();
  await page.getByTestId('med-interval').fill('8');
  await page.getByTestId('med-max').fill('3');
  await page.getByTestId('med-save').click();
  await page.getByTestId('save-later').click();
  const card = page.getByTestId(`med-card-${LONG_MED}`);
  await card.getByTestId('log-dose').click();
  await page.getByTestId('mark-given').click();
  await expect(page.getByTestId('confirm')).toHaveCount(0);
  // The loop below reloads the page: let the first dose finish saving first (no "pending" mark).
  await expect(page.getByTestId('timeline-item')).toHaveCount(1);
  await expect(page.getByTestId('pending-tag')).toHaveCount(0);

  for (const size of [
    { width: 320, height: 568 },
    { width: 375, height: 667 },
  ]) {
    for (const k of [1, 1.35]) {
      const tag = `${size.width}px at ${k * 100}% text`;
      await page.setViewportSize(size);

      await page.goto('/home');
      await expect(card).toBeVisible();
      await setTextScale(page, k);
      expect(await horizontalOverflow(page), `home, ${tag}`).toBeLessThanOrEqual(0);

      // A second dose right away shows the "earlier than your plan" notice: the longest sheet.
      await card.getByTestId('log-dose').click();
      await expect(page.getByTestId('notices')).toBeVisible();
      await onScreen(page, 'mark-given');
      await onScreen(page, 'not-now');
      await page.getByTestId('not-now').click();
      await expect(page.getByTestId('confirm')).toHaveCount(0);

      await page.goto('/report');
      await expect(page.getByTestId('report-day').first()).toBeVisible();
      await setTextScale(page, k);
      expect(await horizontalOverflow(page), `report, ${tag}`).toBeLessThanOrEqual(0);
      for (const big of [k, 2]) {
        await setTextScale(page, big);
        // Each choice too: the picked label is bolder, so wider.
        for (const key of ['7', '14', '30', 'all']) {
          await page.getByTestId(`range-${key}`).click();
          expect(await rangeProblems(page), `range ${key}, ${size.width}px at ${big * 100}% text`).toEqual([]);
        }
      }

      await page.goto('/settings');
      await expect(page.getByTestId('members')).toBeVisible();
      await setTextScale(page, k);
      expect(await horizontalOverflow(page), `settings, ${tag}`).toBeLessThanOrEqual(0);
    }
  }
  await ctx.close();
});

test('confirm sheet: Escape closes it and focus goes back to the button that opened it', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Mom');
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

  const open = page.getByTestId('med-card-Amoxicillin').getByTestId('log-dose');
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('confirm')).toBeVisible();
  // Focus is inside the sheet, and Tab does not leave it.
  for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=confirm]'))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('confirm')).toHaveCount(0);
  await expect(open).toBeFocused();
});
