import { expect, test } from '@playwright/test';
import { apiAs, apiLoad, cleanup, freeCells, signedIn } from './helpers';

test.afterEach(async ({ request }) => cleanup(request));

test('map shows 5x5 grid, legend, distinct transfer point A1', async ({ page, request }) => {
  await signedIn(page, request, 'auditor');
  await expect(page.locator('[data-testid^="cell-"]')).toHaveCount(25);
  await expect(page.getByTestId('cell-A1')).toHaveAttribute('data-state', 'transfer');
  await expect(page.getByTestId('cell-A1')).toContainText('Transfer');
  await expect(page.locator('[data-testid^="cell-"][data-state="transfer"]')).toHaveCount(1);
  const legend = page.getByTestId('legend');
  await expect(legend).toContainText('Free');
  await expect(legend).toContainText('Occupied');
  await expect(legend).toContainText('Transfer point (A1)');
});

test('changes made in another session appear within 5 seconds', async ({ browser, request }) => {
  const [cell] = await freeCells(request, 1);

  // Session B is an auditor just watching the map.
  const watcher = await browser.newContext();
  const watching = await watcher.newPage();
  await signedIn(watching, request, 'auditor');
  const tile = watching.getByTestId(`cell-${cell}`);
  await expect(tile).toHaveAttribute('data-state', 'free');

  // Session A (the API here, standing in for a technician elsewhere) loads a pallet.
  await apiLoad(request, cell);
  await expect(tile).toHaveAttribute('data-state', 'occupied', { timeout: 5_000 });

  // ...and unloads it again.
  await apiAs(request, 'technician', 'post', `/api/locations/${cell}/unload/`);
  await expect(tile).toHaveAttribute('data-state', 'free', { timeout: 5_000 });
  await watcher.close();
});

test('dashboard counts match the API, chart and 7-day history render', async ({ page, request }) => {
  const [cell] = await freeCells(request, 1);
  await apiLoad(request, cell);
  const summary = await (await apiAs(request, 'auditor', 'get', '/api/dashboard/summary/')).json();

  await signedIn(page, request, 'auditor', '/dashboard');
  await expect(page.getByTestId('stat-occupied')).toHaveText(String(summary.occupied));
  await expect(page.getByTestId('stat-free')).toHaveText(String(summary.free));
  expect(summary.occupied + summary.free).toBe(24);

  await expect(page.getByTestId('history-chart').locator('svg').first()).toBeVisible();
  const rows = page.getByTestId('history-table').locator('tbody tr');
  await expect(rows).toHaveCount(7);
  await expect(rows.last()).toContainText('live'); // today is computed from current stock

  // Pallet inspection table lists what we loaded and can be searched.
  await page.getByLabel('Search').fill(cell);
  await expect(page.getByTestId('pallet-table').locator('tbody tr')).toHaveCount(1);
});

test('shuttle page shows the stored identifier, status and battery', async ({ page, request }) => {
  const shuttle = await (await apiAs(request, 'technician', 'get', '/api/shuttle/')).json();
  for (const role of ['technician', 'auditor'] as const) {
    await signedIn(page, request, role, '/shuttle');
    await expect(page.getByTestId('shuttle-id')).toHaveText(shuttle.identifier);
    await expect(page.getByTestId('shuttle-status')).toHaveText(shuttle.status);
    await expect(page.getByTestId('shuttle-battery')).toHaveText(`${shuttle.battery_percent}%`);
  }
});

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('grid fits the screen without sideways scrolling and navigation uses a menu', async ({ page, request }) => {
    await signedIn(page, request, 'technician');
    await expect(page.locator('[data-testid^="cell-"]')).toHaveCount(25);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await page.getByTestId('warehouse-grid').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);

    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('link', { name: 'Shuttle' }).click();
    await expect(page).toHaveURL(/\/shuttle$/);
    await expect(page.getByTestId('shuttle-card')).toBeVisible();
  });
});
