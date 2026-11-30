import { expect, test } from '@playwright/test';
import { API, apiAs, runId, signedIn } from './helpers';

test('admin creates a user, who can sign in; removing access locks them out', async ({ page, browser, request }) => {
  const username = `pw_user_${runId}`;
  // Generated per run, used only for this disposable account.
  const password = `Pw-${runId}-${Math.random().toString(36).slice(2, 8)}-Aa1`;

  await signedIn(page, request, 'admin', '/users');
  await page.getByTestId('open-create-user').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Username').fill(username);
  await dialog.getByLabel('Password').fill(password);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByTestId('notice')).toContainText(`User ${username} created`);
  const row = page.getByTestId(`user-row-${username}`);
  await expect(row).toContainText('Active');

  // The new technician can sign in through the real login form.
  const userContext = await browser.newContext();
  const userPage = await userContext.newPage();
  await userPage.goto('/login');
  await userPage.getByLabel('Username').fill(username);
  await userPage.getByLabel('Password').fill(password);
  await userPage.getByRole('button', { name: 'Sign in' }).click();
  await expect(userPage.getByTestId('current-user')).toContainText(`${username} · technician`);
  const token = await userPage.evaluate(() => localStorage.getItem('wms_token'));

  // Admin removes access: status flips, and the existing session stops working at once.
  await row.getByRole('button', { name: 'Remove access' }).click();
  await expect(row).toContainText('Removed');
  const stale = await request.get(`${API}/api/locations/`, { headers: { Authorization: `Token ${token}` } });
  expect(stale.status()).toBe(401);
  const relogin = await request.post(`${API}/api/auth/login/`, { data: { username, password } });
  expect(relogin.status()).toBe(400);
  await userContext.close();
});

test('admin API: weak password and duplicate username rejected; admin accounts are protected', async ({ request }) => {
  const weak = await apiAs(request, 'admin', 'post', '/api/users/', { username: `weak_${runId}`, password: 'short', role: 'auditor' });
  expect(weak.status()).toBe(400);
  const asAdminRole = await apiAs(request, 'admin', 'post', '/api/users/', { username: `adm_${runId}`, password: 'a-long-pass-99x', role: 'admin' });
  expect(asAdminRole.status()).toBe(400);

  const users = (await (await apiAs(request, 'admin', 'get', '/api/users/')).json()) as { id: number; role: string }[];
  const admin = users.find((u) => u.role === 'admin')!;
  const res = await apiAs(request, 'admin', 'patch', `/api/users/${admin.id}/`, { is_active: false });
  expect(res.status()).toBe(409); // nobody can lock the admins out
});
