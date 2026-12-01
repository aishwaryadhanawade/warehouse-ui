import { expect, test } from '@playwright/test';
import { API, apiAs, apiLoad, cleanup, credentials, freeCells, signedIn } from './helpers';

test.afterEach(async ({ request }) => cleanup(request));

test('login form: bad password is rejected, good credentials reach the map', async ({ page }) => {
  const { username, password } = credentials('technician');
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/); // unauthenticated users are sent to login

  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(`${password}-wrong`);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('login-error')).toContainText('Invalid username or password');

  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('current-user')).toContainText(`${username} · technician`);
  await expect(page.getByTestId('warehouse-grid')).toBeVisible();
});

test('signing out of one session leaves the same user signed in elsewhere', async ({ browser }) => {
  const { username, password } = credentials('technician');
  const signIn = async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/login');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByTestId('current-user')).toContainText(username);
    return { context, page };
  };
  const phone = await signIn();
  const laptop = await signIn();
  const token = (p: typeof phone) => p.page.evaluate(() => localStorage.getItem('wms_token'));
  expect(await token(phone)).not.toBe(await token(laptop)); // each login has its own token

  await phone.page.getByRole('button', { name: 'Sign out' }).click();
  await expect(phone.page).toHaveURL(/\/login$/);

  // The other session keeps working, including after a reload.
  await laptop.page.reload();
  await expect(laptop.page.getByTestId('current-user')).toContainText(username);
  await expect(laptop.page.getByTestId('warehouse-grid')).toBeVisible();
  await phone.context.close();
  await laptop.context.close();
});

test.describe('auditor is read-only', () => {
  test('UI offers no load/unload, but shows pallet details and the dashboard link', async ({ page, request }) => {
    const [cell] = await freeCells(request, 1);
    const { id } = await apiLoad(request, cell);
    await signedIn(page, request, 'auditor');

    await expect(page.getByTestId('open-load')).toHaveCount(0);
    await page.getByTestId(`cell-${cell}`).click();
    await expect(page.getByTestId('pallet-details')).toContainText(id);
    await expect(page.getByRole('button', { name: 'Unload' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);
  });

  test('API returns 403 for load, unload and user admin', async ({ request }) => {
    const [cell] = await freeCells(request, 1);
    await apiLoad(request, cell);
    const load = await apiAs(request, 'auditor', 'post', '/api/pallets/load/', {
      pallet_number: 'X', barcode: 'X', item_name: 'x', quantity: 1, location: cell,
    });
    expect(load.status()).toBe(403);
    expect((await apiAs(request, 'auditor', 'post', `/api/locations/${cell}/unload/`)).status()).toBe(403);
    expect((await apiAs(request, 'auditor', 'get', '/api/users/')).status()).toBe(403);
    // The pallet is still there: the rejected calls changed nothing.
    const stored = await (await apiAs(request, 'auditor', 'get', `/api/locations/${cell}/`)).json();
    expect(stored.state).toBe('occupied');
  });
});

test.describe('technician cannot reach auditor or admin features', () => {
  test('hidden links, redirected routes', async ({ page, request }) => {
    await signedIn(page, request, 'technician');
    await expect(page.getByTestId('open-load')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);

    for (const route of ['/dashboard', '/users']) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByTestId('warehouse-grid')).toBeVisible();
    }
  });

  test('backend enforces it regardless of the UI', async ({ request }) => {
    expect((await apiAs(request, 'technician', 'get', '/api/dashboard/summary/')).status()).toBe(403);
    expect((await apiAs(request, 'technician', 'get', '/api/dashboard/history/')).status()).toBe(403);
    expect((await apiAs(request, 'technician', 'get', '/api/users/')).status()).toBe(403);
    expect((await apiAs(request, 'technician', 'post', '/api/users/', {})).status()).toBe(403);
  });
});

test('unauthenticated API calls are rejected with 401', async ({ request }) => {
  for (const path of ['/api/locations/', '/api/shuttle/', '/api/dashboard/summary/', '/api/users/']) {
    expect((await request.get(`${API}${path}`)).status(), path).toBe(401);
  }
  expect((await request.get(`${API}/health/`)).status()).toBe(200);
});
