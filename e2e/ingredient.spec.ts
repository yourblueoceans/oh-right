/**
 * Two products with the same ingredient (FDA: "Do not use more than one acetaminophen-containing
 * product at a time"), and a limit counted the way labels count it: in 24 hours, not since midnight.
 */
import { expect, test, type Page } from '@playwright/test';

async function addMed(p: Page, o: { name: string; max?: string; ingredient?: string }) {
  await p.getByTestId('med-schedule-as_needed').check({ force: true });
  await p.getByTestId('med-name').fill(o.name);
  await p.getByTestId('med-kind-liquid').check({ force: true });
  await p.getByTestId('med-amount').fill('5');
  await p.getByTestId('med-interval').fill('4');
  if (o.max) await p.getByTestId('med-max').fill(o.max);
  if (o.ingredient) await p.getByTestId(`med-ingredient-${o.ingredient}`).click();
  await p.getByTestId('med-save').click();
}

test('a second acetaminophen product says so before it is logged; the count is in 24 hours', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto('/');
  await page.getByTestId('start').click();
  await page.getByRole('checkbox').check();
  await page.getByTestId('name-input').fill('Sam');
  await page.getByTestId('create-group').click();
  await page.getByTestId('child-name').fill('Mia');
  await page.getByTestId('child-save').click();
  await addMed(page, { name: "Children's Tylenol", max: '5', ingredient: 'acetaminophen' });
  await page.getByTestId('save-later').click();
  await page.getByTestId('tab-medicines').click();
  await page.getByTestId('add-med').click();
  await addMed(page, { name: 'Cold & Cough', ingredient: 'acetaminophen' });
  // The Medicines list shows the ingredient as a fact.
  await expect(page.getByTestId('med-ingredient').first()).toHaveText('Acetaminophen');

  await page.getByTestId('tab-today').click();
  const tylenol = page.getByTestId("med-card-Children's Tylenol");
  await tylenol.getByTestId('log-dose').click();
  await page.getByTestId('mark-given').click();
  await expect(tylenol.getByTestId('today-count')).toHaveText('1 of 5 in 24 h');

  await page.getByTestId('med-card-Cold & Cough').getByTestId('log-dose').click();
  const notice = page.getByTestId('notices').locator('[data-kind="same_ingredient"]');
  await expect(notice).toContainText('Same ingredient');
  await expect(notice).toContainText("Children's Tylenol also has acetaminophen. Sam gave it");
  // Soft, as every notice: the record is still one tap.
  await expect(page.getByTestId('mark-given')).toBeEnabled();
  await page.getByTestId('not-now').click();

  // The details sheet carries the ingredient too.
  await tylenol.getByTestId('med-details').click();
  await expect(page.getByTestId('details-ingredient')).toHaveText('Acetaminophen');
});
