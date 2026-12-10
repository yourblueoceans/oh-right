/**
 * School handoff: a manager puts things on the list, the other caregiver records who at school
 * took one, and the first phone sees it within 3 seconds. Plus take back, report, small
 * screens, keyboard and axe.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

const SYNC_MS = 3_000;

async function newPhone(browser: Browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  return { ctx, page };
}

async function setUpWithEpiPen(page: Page, child = 'Jun') {
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Esther');
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill(child);
  await page.getByTestId('child-save').click();
  await page.getByTestId('med-name').fill('EpiPen Jr');
  await page.getByTestId('med-kind-injector').check({ force: true });
  await page.getByTestId('med-amount').fill('1');
  // An auto-injector is taken to be an emergency pen.
  await expect(page.getByTestId('med-schedule-emergency')).toBeChecked();
  await page.getByTestId('med-expires').fill('2027-03');
  await page.getByTestId('med-place').fill('School');
  await page.getByTestId('med-save').click();
  await page.getByTestId('save-later').click();
  // School handoff lives on the Medicines tab, under the emergency medicines.
  await page.getByTestId('tab-medicines').click();
  await expect(page.getByTestId('open-school')).toBeVisible();
}

test('two phones: a handoff on one shows on the other within 3 seconds, and lands in the report', async ({ browser }) => {
  const mom = await newPhone(browser);
  await setUpWithEpiPen(mom.page);
  await expect(mom.page.getByTestId('school-summary')).toHaveText('What the school has from you this year');

  await mom.page.getByTestId('tab-team').click();
  const link = await mom.page.getByTestId('manager-invite').inputValue();
  await mom.page.getByTestId('tab-medicines').click();
  await mom.page.getByTestId('open-school').click();
  await expect(mom.page.getByTestId('handoff-year')).toContainText('school year');
  for (const label of ['EpiPen Jr', 'Allergy action plan', 'Medicine authorization form'])
    await mom.page.getByTestId(`add-${label}`).click();
  await expect(mom.page.getByTestId('handoff-count')).toHaveText('0 of 3 handed over');
  // A chip that was added leaves the pool; no dose anywhere.
  await expect(mom.page.getByTestId('add-EpiPen Jr')).toHaveCount(0);
  await expect(mom.page.getByTestId('handoff-EpiPen Jr')).toContainText('Expires Mar 2027');
  await expect(mom.page.getByTestId('handoff-list')).not.toContainText('1 pen');

  const dad = await newPhone(browser);
  await dad.page.goto(new URL(link).pathname);
  await dad.page.getByRole('checkbox').check();
  await dad.page.getByTestId('name-input').fill('Dan');
  await dad.page.getByTestId('join').click();
  await dad.page.getByTestId('tab-medicines').click();
  await expect(dad.page.getByTestId('school-summary')).toHaveText('0 of 3 handed over');
  await dad.page.getByTestId('open-school').click();

  const sheetOpener = dad.page.getByTestId('handoff-EpiPen Jr').getByTestId('hand-over');
  await sheetOpener.click();
  await expect(dad.page.getByTestId('mark-handed')).toBeDisabled();
  await dad.page.getByTestId('handover-to').fill('  Nurse Kim ');
  const t0 = Date.now();
  await dad.page.getByTestId('mark-handed').click();
  await expect(dad.page.getByTestId('toast')).toContainText('EpiPen Jr: Nurse Kim took it');

  await expect(mom.page.getByTestId('handoff-EpiPen Jr').getByTestId('handoff-took')).toHaveText('Nurse Kim took it', { timeout: SYNC_MS });
  console.log(`handoff sync: ${Date.now() - t0} ms`);
  await expect(mom.page.getByTestId('handoff-EpiPen Jr')).toContainText('From Dan');
  await expect(mom.page.getByTestId('handoff-count')).toHaveText('1 of 3 handed over');

  // An earlier day, picked afterwards: shows the date only.
  await dad.page.getByTestId('handoff-Allergy action plan').getByTestId('hand-over').click();
  await dad.page.getByRole('button', { name: 'Nurse Kim' }).click();
  await dad.page.getByTestId('handover-earlier').click();
  await expect(dad.page.getByTestId('handover-day')).toBeVisible();
  await dad.page.getByTestId('mark-handed').click();
  await expect(mom.page.getByTestId('handoff-Allergy action plan')).toContainText('Nurse Kim took it', { timeout: SYNC_MS });
  await expect(mom.page.getByTestId('handoff-Allergy action plan')).not.toContainText(/AM|PM/);

  // Take back (manager): the other phone sees who did it.
  await mom.page.getByTestId('edit-handoffs').click();
  await mom.page.getByTestId('handoff-Allergy action plan').getByTestId('undo-handoff').click();
  await expect(dad.page.getByTestId('handoff-Allergy action plan')).toContainText('Taken back by Esther', { timeout: SYNC_MS });
  // Remove, then put back from the toast.
  await mom.page.getByTestId('handoff-Medicine authorization form').getByTestId('remove-handoff').click();
  await expect(dad.page.getByTestId('handoff-Medicine authorization form')).toHaveCount(0, { timeout: SYNC_MS });
  await mom.page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
  await expect(dad.page.getByTestId('handoff-Medicine authorization form')).toBeVisible({ timeout: SYNC_MS });
  await mom.page.getByTestId('edit-handoffs').click();

  await mom.page.getByRole('button', { name: 'Back' }).click();
  await expect(mom.page.getByTestId('school-summary')).toHaveText('1 of 3 handed over');
  await mom.page.getByTestId('tab-history').click();
  const rows = mom.page.getByTestId('report-handoff-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('Nurse Kim');
  await expect(rows.first()).toContainText('Dan');

  await mom.ctx.close();
  await dad.ctx.close();
});

test('school handoff: fits 320px at large text, sheet works from the keyboard, passes axe', async ({ browser }) => {
  test.setTimeout(150_000);
  const { ctx, page } = await newPhone(browser, { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await setUpWithEpiPen(page, 'Alexandria Montgomery');
  await page.getByTestId('open-school').click();
  await page.getByTestId('add-other').fill('Spare inhaler with spacer and a printed copy of the plan');
  await page.getByTestId('add-other-save').click();
  await page.getByTestId('add-all').click();
  await expect(page.getByTestId('handoff-count')).toHaveText('0 of 9 handed over');

  for (const k of [1, 1.35, 2]) {
    await page.evaluate((k) => (document.documentElement.style.fontSize = `${106.25 * k}%`), k);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `school at ${k * 100}% text`).toBeLessThanOrEqual(0);
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = ''));

  const opener = page.getByTestId('handoff-EpiPen Jr').getByTestId('hand-over');
  await opener.click();
  await expect(page.getByTestId('handover-sheet')).toBeVisible();
  const box = await page.getByTestId('mark-handed').boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(568.5);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('handover-sheet')).toHaveCount(0);
  await expect(opener).toBeFocused();

  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.map((v) => `${scheme} school: ${v.id} ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    await opener.click();
    await page.getByTestId('handover-to').fill('Nurse Kim');
    const s = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(s.violations.map((v) => `${scheme} sheet: ${v.id} ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    await page.keyboard.press('Escape');
  }
  await ctx.close();
});
