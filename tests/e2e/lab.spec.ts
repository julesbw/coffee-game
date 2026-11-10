import { expect, test } from '@playwright/test';

test('opens an isolated lab and configures a locked Matcha Latte attempt', async ({ page }) => {
  await page.goto('/lab/barista');
  await expect(page).toHaveTitle(/Barista Lab/);
  await expect(page.locator('#lab-drink option[value="5"]')).toContainText('Matcha Latte');

  const isolation = await page.evaluate(() => ({
    hasProductionDebug: Boolean((window as any).__cafeDebug),
    hasLabDebug: Boolean((window as any).__cafeLabDebug),
    savedKeys: Object.keys(localStorage),
  }));
  expect(isolation.hasProductionDebug).toBe(false);
  expect(isolation.hasLabDebug).toBe(true);
  expect(isolation.savedKeys).toEqual([]);

  await page.locator('#lab-drink').selectOption('5');
  await page.locator('#lab-layers').selectOption('2');
  await page.locator('#lab-band').fill('1.5');
  await page.locator('#lab-drift').fill('0.75');
  await page.locator('#lab-time').fill('45');
  await page.locator('#lab-start').click();

  await expect(page.locator('#lab-ticket')).toContainText('Matcha Latte');
  await expect(page.locator('#lab-pour-part')).toBeVisible();
  await expect(page.locator('#lab-layers')).toHaveValue('2');
  await page.keyboard.press('1');
  await expect(page.locator('#lab-bottle-list .lab-bottle.active')).toHaveCount(1);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(page.locator('#lab-feedback')).not.toHaveText('Choose a drink to begin.');

  const configuration = await page.evaluate(() => (window as any).__cafeLabDebug.engine.getActiveSettings());
  expect(configuration).toMatchObject({ drink: 5, tuning: { bandMultiplier: 1.5, driftMultiplier: .75, layerCount: 2, timeLimit: 45 } });
});

test('records manual history, runs separate simulations, replays, and exports results', async ({ page }) => {
  await page.goto('/lab/barista');
  await expect(page.locator('#lab-drink')).toBeVisible();
  const manualCount = await page.evaluate(() => {
    const debug = (window as any).__cafeLabDebug;
    const settings = { drink: 0, customization: 'normal', tuning: { bandMultiplier: 1, driftMultiplier: 1, layerCount: null, timeLimit: null, penaltyMultiplier: 1 } };
    const bestStop = (engine: any, center: number) => {
      let bestAt = 0; let bestDiff = Number.POSITIVE_INFINITY;
      for (let offset = 0; offset <= 3500; offset += 5) {
        const diff = Math.abs(engine.needlePosition(offset) - center);
        if (diff < bestDiff) { bestAt = offset; bestDiff = diff; }
      }
      return bestAt;
    };
    for (let index = 0; index < 10; index += 1) {
      debug.engine.start(settings, 100 + index, 0);
      const session = debug.engine.getActiveSession();
      debug.engine.stopNeedle(bestStop(debug.engine, session.gaugeCenter));
    }
    debug.engine.start(settings, 999, 0);
    const failed = debug.engine.getActiveSession();
    let worstAt = 0; let worstDiff = -1;
    for (let offset = 0; offset <= 3500; offset += 5) {
      const diff = Math.abs(debug.engine.needlePosition(offset) - failed.gaugeCenter);
      if (diff > worstDiff) { worstAt = offset; worstDiff = diff; }
    }
    debug.engine.stopNeedle(worstAt);
    return debug.engine.getManualAttempts(0).length;
  });
  expect(manualCount).toBe(10);
  await expect(page.locator('#lab-manual-total')).toHaveText('10');
  await expect(page.locator('#lab-history [data-replay]')).toHaveCount(1);
  await page.locator('#lab-history [data-replay]').click();
  await expect(page.locator('#lab-replay-message')).toContainText('Deterministic replay matched');

  await page.locator('#lab-sim-attempts').fill('10');
  await page.locator('#lab-sim-accuracy').fill('70');
  await page.locator('#lab-simulate').click();
  await expect(page.locator('#lab-sim-total')).toHaveText('10');
  await expect(page.locator('#lab-sim-history tr')).toHaveCount(10);
  await expect(page.locator('#lab-manual-total')).toHaveText('10');

  const jsonDownload = page.waitForEvent('download');
  await page.locator('#lab-export-json').click();
  expect((await jsonDownload).suggestedFilename()).toBe('cafe-imperio-barista-lab.json');
  const csvDownload = page.waitForEvent('download');
  await page.locator('#lab-export-csv').click();
  expect((await csvDownload).suggestedFilename()).toBe('cafe-imperio-barista-lab.csv');
});
