import { expect, test, type Page } from '@playwright/test';

async function startNew(page: Page, slot = '1') {
  await page.goto('/');
  await page.locator(`[data-slot-play="${slot}"]`).click();
  await expect(page.locator('#slot-screen')).toBeHidden();
}

test('switches slots and imports a v0.8.2 JSON envelope', async ({ page }) => {
  await startNew(page, '1');
  const json = await page.evaluate(() => {
    const debug = (window as any).__cafeDebug;
    const state = debug.game.getState();
    state.money = 777;
    state.recipes = [0, 1, 2];
    state.mastery[2] = 4;
    state.branches[0].staff.push({ id: state.id++, name: 'Importado', skill: 3, pace: 4, wage: 1.8, exp: 12 });
    return JSON.stringify({ format: 'cafe-imperio-save', schemaVersion: 1, gameVersion: '0.8.2', exportedAt: new Date().toISOString(), slot: { number: 1, name: 'Slot 1' }, state: debug.game.getStateForSave() });
  });
  await page.locator('#open-slots').click();
  await page.locator('[data-slot-import="2"]').click();
  await page.locator('#slot-file').setInputFiles({ name: 'cafe-imperio-save.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await expect(page.locator('#slot-feedback')).toContainText('Partida importada');
  await page.locator('[data-slot-play="2"]').click();
  await expect(page.locator('#cash')).toContainText('$777');
  await expect(page.locator('#roster')).toContainText('Importado');
  await expect(page.locator('#recipes')).toContainText('Cappuccino');
});

test('supports hiring, dismissal confirmation, and multi-layer workshop input', async ({ page }, testInfo) => {
  await startNew(page);
  await page.evaluate(() => {
    const debug = (window as any).__cafeDebug;
    const state = debug.game.getState();
    state.money = 10000;
    state.manualCount = 3;
    state.recipes = [0, 2];
    state.branches[0].queue.push({ id: state.id++, drink: 2, patience: 30, maxPatience: 30, wish: null, custom: 'normal' });
    debug.ui.render();
  });
  await page.locator('#hire').click();
  await expect(page.locator('[data-dismiss]')).toHaveCount(1);
  await page.locator('[data-dismiss]').click();
  await expect(page.locator('#dismiss-modal')).toBeVisible();
  await page.locator('#dismiss-confirm').click();
  await expect(page.locator('[data-dismiss]')).toHaveCount(0);
  await page.evaluate(() => {
    const debug = (window as any).__cafeDebug;
    const state = debug.game.getState();
    state.manualCount = 3;
    state.branches[0].queue.length = 0;
    state.branches[0].queue.push({ id: state.id++, drink: 2, patience: 30, maxPatience: 30, wish: null, custom: 'normal' });
    debug.ui.render();
  });
  const started = await page.evaluate(() => {
    const debug = (window as any).__cafeDebug;
    const session = debug.game.beginManual();
    debug.ui.render();
    return { started: !!session, queue: debug.game.getState().branches[0].queue.length, phase: session?.phase ?? null, manualCount: debug.game.getState().manualCount };
  });
  expect(started.started).toBe(true);
  await expect(page.locator('#pour-part')).toBeVisible();
  await expect(page.locator('[data-bottle]')).toHaveCount(4);
  await page.locator('[data-bottle="Espresso"]').dispatchEvent('click');
  const activate = testInfo.project.name === 'mobile' ? (selector: string) => page.locator(selector).tap() : (selector: string) => page.locator(selector).click({ force: true });
  await activate('#pour-hold');
  await expect(page.locator('#feedback')).toContainText('Pausa');
});

test('requires both Latte needle phases and isolates Space input across workshop modes', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'Desktop focus mode is only available on desktop layouts.');
  await startNew(page);
  await page.evaluate(() => {
    const debug = (window as any).__cafeDebug;
    const state = debug.game.getState();
    state.manualCount = 3;
    state.branches[0].queue.length = 0;
    state.branches[0].queue.push({ id: state.id++, drink: 1, patience: 30, maxPatience: 30, wish: null, custom: 'normal' });
    const session = debug.game.beginManual();
    if (!session) throw new Error('Manual session was not created.');
    session.gaugeCenter = 0;
    session.gaugeSpan = 15;
    session.gaugeSpeed = 1;
    session.phaseAt = performance.now();
    debug.ui.render();
  });

  await expect(page.locator('#gauge-instruction')).toContainText('Extracción (1/2)');
  await expect(page.locator('#steps')).toContainText('Extracción (1/2)');
  await expect(page.locator('body')).toHaveClass(/desktop-focus/);

  await page.keyboard.press('F');
  await expect(page.locator('body')).not.toHaveClass(/desktop-focus/);
  await page.keyboard.down('Space');
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true })));
  await expect(page.locator('#gauge-instruction')).toContainText('Texturizado de leche (2/2)');
  const middle = await page.evaluate(() => {
    const session = (window as any).__cafeDebug.game.getManual();
    return { needleIndex: session?.needleIndex ?? -1, stationVisible: !(document.getElementById('station') as HTMLElement).hidden };
  });
  expect(middle).toEqual({ needleIndex: 1, stationVisible: true });
  await page.keyboard.up('Space');

  await page.keyboard.press('F');
  await expect(page.locator('body')).toHaveClass(/desktop-focus/);
  await page.keyboard.press('Space');
  await expect(page.locator('#station')).toBeHidden();
});

test('renders a usable needle target after an advanced recipe pour', async ({ page }) => {
  await startNew(page);
  await page.evaluate(() => {
    const debug = (window as any).__cafeDebug;
    const state = debug.game.getState();
    state.manualCount = 3;
    state.branches[0].queue.length = 0;
    state.branches[0].queue.push({ id: state.id++, drink: 2, patience: 30, maxPatience: 30, wish: null, custom: 'normal' });
    debug.game.beginManual();
    const session = debug.game.getManual();
    if (!session) throw new Error('Manual session was not created.');
    session.pourIndex = session.plan.length - 1;
    session.bottle = session.plan[session.pourIndex].name;
    session.pouring = true;
    session.totalFill = 70;
    session.currentPour = 30;
    session.lastPourFrame = performance.now();
    debug.game.endPour(performance.now());
    debug.ui.render();
  });

  await expect(page.locator('#gauge-part')).toBeVisible();
  const zones = await page.evaluate(() => ({
    good: parseFloat((document.getElementById('good-zone') as HTMLElement).style.width),
    sweet: parseFloat((document.getElementById('sweet-zone') as HTMLElement).style.width),
  }));
  expect(zones.good).toBeGreaterThan(20);
  expect(zones.sweet).toBeGreaterThan(5);
});
