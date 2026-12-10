/**
 * A caregiver opens the invite link inside KakaoTalk's built-in browser (iPhone user agent).
 * The page asks them to switch to Safari, and joining still works there.
 */
import { expect, test } from '@playwright/test';

const KAKAO_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.9.0';

test('joining from KakaoTalk in-app browser shows the Safari hint and still works', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await a.goto('/');
  await a.getByTestId('start').click();
  await a.getByRole('checkbox').check();
  await a.getByTestId('name-input').fill('Mom');
  await a.getByTestId('create-group').click();
  await a.getByTestId('child-name').fill('Mia');
  await a.getByTestId('child-save').click();
  await a.getByTestId('med-name').fill('Amoxicillin');
  await a.getByTestId('med-kind-other').click();
  await a.getByTestId('med-amount').fill('250');
  await a.getByTestId('med-unit').selectOption('mg');
  await a.getByTestId('med-schedule-scheduled').check();
  await a.getByTestId('med-save').click();
  await a.getByTestId('save-later').click();
  await a.getByTestId('tab-team').click();
  const link = await a.getByTestId('manager-invite').inputValue();
  await a.getByTestId('tab-today').click();
  await expect(a.getByTestId('inapp-banner')).toHaveCount(0);

  const bctx = await browser.newContext({ userAgent: KAKAO_IOS });
  const b = await bctx.newPage();
  await b.goto(new URL(link).pathname, { waitUntil: 'commit' });
  await expect(b.getByTestId('inapp-banner')).toContainText('Please open this page in Safari');
  await expect(b.getByRole('link', { name: 'Open in Safari' })).toHaveAttribute('href', /^kakaotalk:\/\/web\/openExternal\?url=/);
  await b.getByRole('checkbox').check();
  await b.getByTestId('name-input').fill('Dad');
  await b.getByTestId('join').click();
  await expect(b.getByTestId('med-card-Amoxicillin')).toBeVisible();
  await b.getByTestId('log-dose').click();
  await b.getByTestId('mark-given').click();
  await expect(a.getByTestId('timeline-item').first()).toContainText('Amoxicillin 250 mg · Dad', { timeout: 3000 });
});

test('a dose tapped just before the app closes is not lost (memory-only cache)', async ({ browser }) => {
  // KakaoTalk's browser gets a memory-only Firestore cache, the worst case for a quick close.
  const ctx = await browser.newContext({ userAgent: KAKAO_IOS });
  const p = await ctx.newPage();
  await p.goto('/', { waitUntil: 'commit' });
  await p.getByTestId('start').click();
  await p.getByRole('checkbox').check();
  await p.getByTestId('name-input').fill('Mom');
  await p.getByTestId('create-group').click();
  await p.getByTestId('child-name').fill('Mia');
  await p.getByTestId('child-save').click();
  await p.getByTestId('med-name').fill('Amoxicillin');
  await p.getByTestId('med-kind-other').click();
  await p.getByTestId('med-amount').fill('250');
  await p.getByTestId('med-unit').selectOption('mg');
  await p.getByTestId('med-schedule-scheduled').check();
  await p.getByTestId('med-save').click();
  await p.getByTestId('save-later').click();
  const card = p.getByTestId('med-card-Amoxicillin');
  await expect(card).toBeVisible();

  // The server can't be reached at the moment of the tap, then the app is reloaded.
  await p.route('**://127.0.0.1:8080/**', (r) => r.abort());
  await card.getByTestId('log-dose').click();
  await p.getByTestId('mark-given').click();
  await expect(p.getByTestId('timeline-item')).toHaveCount(1);
  // Proof it didn't reach the server yet: still marked pending a moment later.
  await p.waitForTimeout(1500);
  await expect(p.getByTestId('pending-tag')).toHaveCount(1);
  await p.reload();
  await p.waitForTimeout(1500);
  await p.unroute('**://127.0.0.1:8080/**');

  await expect(card.getByTestId('card-last')).toContainText('Mom', { timeout: 10_000 });
  await expect(p.getByTestId('timeline-item')).toHaveCount(1);
  await expect(p.getByTestId('pending-tag')).toHaveCount(0, { timeout: 10_000 });
  // Opening the app again doesn't send it twice.
  await p.reload();
  await expect(p.getByTestId('timeline-item')).toHaveCount(1);
  await p.waitForTimeout(1500);
  await expect(p.getByTestId('timeline-item')).toHaveCount(1);
});
