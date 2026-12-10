/** Tester feedback (Dec 2026): a short note with a dose, and closing sheets the phone way. */
import { expect, test, type Browser, type Page } from '@playwright/test';

async function setUp(browser: Browser) {
  const mom = await (await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } })).newPage();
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

const open = (p: Page) => p.getByTestId('med-card-Amoxicillin').getByTestId('log-dose').click();

/** A finger pulling the sheet down by `dy` pixels in six moves, `stepMs` apart. */
async function pull(p: Page, dy: number, stepMs: number, holdMs = 0) {
  await p.getByTestId('confirm').evaluate(async (el, [dy, stepMs, holdMs]) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y0 = r.top + 40;
    const touch = (y: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    const fire = (type: string, y: number) =>
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === 'touchend' ? [] : [touch(y)],
          changedTouches: [touch(y)],
        }),
      );
    fire('touchstart', y0);
    for (let i = 1; i <= 6; i++) {
      await new Promise((r) => setTimeout(r, stepMs));
      fire('touchmove', y0 + (dy * i) / 6);
    }
    if (holdMs) await new Promise((r) => setTimeout(r, holdMs));
    fire('touchend', y0 + dy);
  }, [dy, stepMs, holdMs]);
}

test('a note logged on one phone shows on the other, in the list and the report', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await open(mom);
  // Folded away by default so the usual log stays one tap.
  await expect(mom.getByTestId('dose-note')).toHaveCount(0);
  await mom.getByTestId('add-note').click();
  await mom.getByTestId('dose-note').fill('  Spat out half  ');
  await mom.getByTestId('mark-given').click();

  await expect(dad.getByTestId('dose-note-shown')).toHaveText('“Spat out half”', { timeout: 5_000 });
  await dad.getByTestId('tab-history').click();
  await expect(dad.getByTestId('report-row').first()).toContainText('Spat out half');

  // Without a note nothing extra is written or shown.
  await open(mom);
  await mom.getByTestId('mark-given').click();
  await expect(mom.getByTestId('timeline-item')).toHaveCount(2);
  await expect(mom.getByTestId('dose-note-shown')).toHaveCount(1);
});

test('sheets close by tapping the page behind or pulling down; a short pull settles back', async ({ browser }) => {
  const { mom } = await setUp(browser);

  await open(mom);
  await expect(mom.getByTestId('confirm')).toBeVisible();
  await mom.mouse.click(195, 30); // the dimmed page above the sheet
  await expect(mom.getByTestId('confirm')).toHaveCount(0);

  await open(mom);
  await mom.waitForTimeout(700); // let it finish rising
  await pull(mom, 40, 80); // slow and short: not a flick
  await mom.waitForTimeout(400);
  await expect(mom.getByTestId('confirm')).toBeVisible();
  await expect.poll(() => mom.getByTestId('confirm').evaluate((el) => (el as HTMLElement).style.translate)).toBe('');

  // A quick short pull, then holding still before letting go: settles back, not a flick.
  await pull(mom, 60, 8, 600);
  await mom.waitForTimeout(400);
  await expect(mom.getByTestId('confirm')).toBeVisible();

  await pull(mom, 320, 16);
  await expect(mom.getByTestId('confirm')).toHaveCount(0);
  // Nothing was logged by closing.
  await expect(mom.getByTestId('timeline-item')).toHaveCount(0);
});

test('picking what kind of medicine it is sets the unit; the strength shows when logging', async ({ browser }) => {
  const { mom } = await setUp(browser);
  await mom.getByTestId('tab-medicines').click();
  await mom.getByTestId('add-med').click();
  await mom.getByTestId('med-name').fill('Albuterol');
  // Nothing to type a dose into until the kind is chosen; the app suggests no dose.
  await expect(mom.getByTestId('med-amount')).toHaveCount(0);
  await mom.getByTestId('med-kind-liquid').click();
  await expect(mom.getByTestId('med-unit-fixed')).toHaveText('mL');
  await mom.getByTestId('med-kind-inhaler').click();
  await expect(mom.getByTestId('med-unit-fixed')).toHaveText('puff');
  await expect(mom.getByTestId('med-amount')).toHaveValue('');
  await expect(mom.getByTestId('med-unit')).toHaveCount(0);
  await mom.getByTestId('med-strength').fill('90 mcg per puff');
  await mom.getByTestId('med-amount').fill('2');
  await mom.getByTestId('med-schedule-as_needed').check();
  await mom.getByTestId('med-save').click();
  await mom.getByTestId('tab-today').click();
  const card = mom.getByTestId('med-card-Albuterol');
  await expect(card.locator('.label-dose')).toHaveText('2 puff');
  await card.getByTestId('log-dose').click();
  await expect(mom.getByTestId('confirm-title')).toContainText('90 mcg per puff');
});

test('an emergency medicine sits apart on home, with its expiry month and where it is kept', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await mom.getByTestId('tab-medicines').click();
  await mom.getByTestId('add-med').click();
  await mom.getByTestId('med-name').fill('EpiPen Jr');
  // Every medicine may carry its expiry month (for the Medicines tab); for everyday ones it's optional.
  await mom.getByTestId('med-kind-liquid').click();
  await expect(mom.getByTestId('med-expires')).toHaveCount(1);
  // A new auto-injector is taken to be an emergency pen: no schedule to fill in.
  await mom.getByTestId('med-kind-injector').click();
  await expect(mom.getByTestId('med-schedule-emergency')).toBeChecked();
  await expect(mom.getByTestId('med-interval')).toHaveCount(0);
  await mom.getByTestId('med-purpose-Allergic reaction').click();
  // A month a long way off, so the card says plainly that it's in date.
  await mom.getByTestId('med-expires').fill('2099-03');
  await mom.getByTestId('med-place').fill('School');
  await mom.getByTestId('med-amount').fill('1');
  await mom.getByTestId('med-save').click();
  await mom.getByTestId('tab-today').click();

  // On the other phone too: under "For emergencies", after the everyday medicine.
  for (const p of [mom, dad]) {
    const group = p.getByTestId('emergency-group');
    await expect(group.getByTestId('med-card-EpiPen Jr')).toBeVisible();
    await expect(group.getByTestId('med-card-Amoxicillin')).toHaveCount(0);
    await expect(group.getByTestId('card-ready')).toHaveText('Expires Mar 2099');
    await expect(group.getByTestId('card-place')).toContainText('Kept at School');
  }

  // A use shows as big as a dose on the other phone.
  await mom.getByTestId('med-card-EpiPen Jr').getByTestId('log-dose').click();
  await mom.getByTestId('mark-given').click();
  await expect(dad.getByTestId('med-card-EpiPen Jr').locator('.ago')).toHaveText('Just now');
});

test('what a medicine is for shows under its name on both phones and in its details', async ({ browser }) => {
  const { mom, dad } = await setUp(browser);
  await mom.getByTestId('tab-medicines').click();
  await mom.getByTestId('add-med').click();
  await mom.getByTestId('med-schedule-as_needed').check();
  await mom.getByTestId('med-name').fill("Children's Tylenol");
  await mom.getByTestId('med-kind-liquid').click();
  // Its own list for "only when needed"; a second tap clears the choice.
  await mom.getByTestId('med-purpose-Fever or pain').click();
  await expect(mom.getByTestId('med-purpose-Fever or pain')).toHaveAttribute('aria-pressed', 'true');
  await mom.getByTestId('med-purpose-Fever or pain').click();
  await expect(mom.getByTestId('med-purpose-Fever or pain')).toHaveAttribute('aria-pressed', 'false');
  // Anything else can be typed.
  await mom.getByTestId('med-purpose-other').click();
  await mom.getByTestId('med-purpose-text').fill('Ear infection');
  await mom.getByTestId('med-amount').fill('5');
  await expect(mom.getByText('At least __ hours apart')).toBeVisible();
  await mom.getByTestId('med-interval').fill('4');
  await mom.getByTestId('med-save').click();
  await mom.getByTestId('tab-today').click();
  for (const p of [mom, dad]) await expect(p.getByTestId("med-card-Children's Tylenol").getByTestId('med-purpose')).toHaveText('· For ear infection');

  // And in the details sheet.
  await mom.getByTestId("med-card-Children's Tylenol").getByTestId('med-details').click();
  await expect(mom.getByTestId('med-sheet')).toContainText('For ear infection');
});

