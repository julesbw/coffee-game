import { expect, test } from '@playwright/test';

test('starts a new slot and renders the playable café shell', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#slot-screen')).toBeVisible();
  await expect(page.locator('[data-slot-play="1"]')).toContainText('Nueva partida');
  await page.locator('[data-slot-play="1"]').click();
  await expect(page.locator('#slot-screen')).toBeHidden();
  await expect(page.locator('#branch-title')).toHaveText('Esquina Aurora');
  await expect(page.locator('#cash')).toContainText('$320');
  await expect(page.locator('#build-version')).toContainText('v0.8.4');
  await expect(page.locator('#scene')).toBeVisible();
});

test('keeps the primary business metrics sticky and shortcuts secondary', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-slot-play="1"]').click();

  await expect(page.locator('#cash')).toContainText('$320');
  await expect(page.locator('#rating')).toContainText('76 / 100');
  await expect(page.locator('#flow')).toHaveText('—');
  await expect(page.locator('#finance-panel')).toContainText('Últimos 30 s');
  await expect(page.locator('#desktop-toolbar')).toBeVisible();
  await expect(page.locator('#desktop-toolbar [data-jump]')).toHaveCount(5);

  const sticky = await page.locator('.top').evaluate(element => getComputedStyle(element).position);
  expect(sticky).toBe('sticky');

  await page.evaluate(() => {
    const debug = (window as Window & { __cafeDebug?: { game: { getState: () => { money: number; branches: Array<{ rating: number }> } }; ui: { render: () => void } } }).__cafeDebug;
    if (!debug) throw new Error('Debug bridge unavailable');
    const state = debug.game.getState();
    state.money = 123;
    state.branches[0]!.rating = 88;
    debug.ui.render();
  });
  await expect(page.locator('#cash')).toContainText('$123');
  await expect(page.locator('#rating')).toContainText('88 / 100');
});

test('keeps Space from scrolling while a manual workshop is active', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-slot-play="1"]').click();
  await page.locator('#manual-btn').click();
  await page.locator('#manual-btn').click();
  await page.locator('#manual-btn').click();
  await page.evaluate(() => {
    const debug = (window as Window & { __cafeDebug?: { game: { getState: () => { branches: Array<{ queue: unknown[] }>; id: number } } } }).__cafeDebug;
    if (!debug) throw new Error('Debug bridge unavailable');
    const state = debug.game.getState();
    state.branches[0]?.queue.push({ id: state.id++, drink: 0, patience: 30, maxPatience: 30, wish: null, custom: 'normal' });
  });
  await page.locator('#manual-btn').click();
  await expect(page.locator('#station')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 320));
  const before = await page.evaluate(() => window.scrollY);
  const repeatedPrevented = await page.evaluate(() => {
    const debug = (window as any).__cafeDebug;
    const state = debug.game.getState();
    state.branches[0].queue.length = 0;
    state.branches[0].queue.push({ id: state.id++, drink: 0, patience: 30, maxPatience: 30, wish: null, custom: 'normal' });
    debug.game.beginManual();
    debug.ui.render();
    const event = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true, repeat: true });
    document.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(repeatedPrevented).toBe(true);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  const after = await page.evaluate(() => window.scrollY);
  expect(after).toBe(before);
});
