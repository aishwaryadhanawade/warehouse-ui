import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const API = (process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

export type Role = 'admin' | 'auditor' | 'technician';

/** Demo credentials come from the same EVAL_* variables the API's seed_demo reads. Never hard-coded. */
export function credentials(role: Role) {
  const key = role.toUpperCase();
  const username = process.env[`EVAL_${key}_USERNAME`] || `demo_${role}`;
  const password = process.env[`EVAL_${key}_PASSWORD`];
  if (!password) throw new Error(`Set EVAL_${key}_PASSWORD (and run the API's seed_demo) before running the tests.`);
  return { username, password };
}

// One API login per role per run keeps us well under the API's login throttle.
const tokens = new Map<Role, string>();

export async function tokenFor(request: APIRequestContext, role: Role): Promise<string> {
  const cached = tokens.get(role);
  if (cached) return cached;
  const res = await request.post(`${API}/api/auth/login/`, { data: credentials(role) });
  expect(res.status(), `API login for ${role}`).toBe(200);
  const token = (await res.json()).token as string;
  tokens.set(role, token);
  return token;
}

export async function apiAs(request: APIRequestContext, role: Role, method: 'get' | 'post' | 'patch', path: string, data?: unknown) {
  const token = await tokenFor(request, role);
  return request[method](`${API}${path}`, { data, headers: { Authorization: `Token ${token}` } });
}

/** Skip the login form (covered by its own test) by seeding the session token before the app boots. */
export async function signedIn(page: Page, request: APIRequestContext, role: Role, path = '/') {
  const token = await tokenFor(request, role);
  await page.addInitScript((t) => localStorage.setItem('wms_token', t), token);
  await page.goto(path);
}

/** Unique, run-scoped identifiers so reruns never collide and cleanup can find our pallets. */
export const runId = Date.now().toString(36);
let counter = 0;
export function uniq(prefix = 'PW') {
  counter += 1;
  return `${prefix}-${runId}-${counter}`;
}

export async function freeCells(request: APIRequestContext, count: number): Promise<string[]> {
  const res = await apiAs(request, 'technician', 'get', '/api/locations/');
  const cells = (await res.json()) as { code: string; state: string }[];
  const free = cells.filter((c) => c.state === 'free').map((c) => c.code);
  expect(free.length, 'enough free locations for this test').toBeGreaterThanOrEqual(count);
  return free.slice(-count); // take from the far end of the grid, away from seeded pallets
}

export async function apiLoad(request: APIRequestContext, location: string, role: Role = 'technician') {
  const id = uniq();
  const res = await apiAs(request, role, 'post', '/api/pallets/load/', {
    pallet_number: id, barcode: `BC-${id}`, item_name: 'Playwright item', quantity: 3, location,
  });
  expect(res.status(), await res.text()).toBe(201);
  return { id, pallet: await res.json() };
}

/** Remove every in-stock pallet created by this run (called after each test). */
export async function cleanup(request: APIRequestContext) {
  const res = await apiAs(request, 'admin', 'get', `/api/pallets/?search=PW-${runId}`);
  if (res.status() !== 200) return;
  for (const p of (await res.json()) as { location: string; pallet_number: string }[]) {
    await apiAs(request, 'admin', 'post', `/api/locations/${p.location}/unload/`);
  }
}

export interface PalletInput { number: string; barcode: string; item: string; qty: string; cell: string }

/** Fill and submit the Load dialog through the UI. */
export async function uiLoad(page: Page, p: PalletInput) {
  await page.getByTestId('open-load').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Pallet number').fill(p.number);
  await dialog.getByLabel('Barcode').fill(p.barcode);
  await dialog.getByLabel('Item / product name').fill(p.item);
  await dialog.getByLabel('Quantity').fill(p.qty);
  await dialog.getByTestId('load-location').click();
  await page.getByTestId(`load-option-${p.cell}`).click();
  await dialog.getByRole('button', { name: 'Load pallet' }).click();
}
