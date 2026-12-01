import { expect, test } from '@playwright/test';
import { apiAs, apiLoad, cleanup, freeCells, signedIn, uiLoad, uniq } from './helpers';

test.afterEach(async ({ request }) => cleanup(request));

test.describe('load and unload (technician)', () => {
  test('load a pallet, see it occupied with details, then unload it', async ({ page, request }) => {
    const [cell] = await freeCells(request, 1);
    const id = uniq();
    await signedIn(page, request, 'technician');
    await expect(page.getByTestId(`cell-${cell}`)).toHaveAttribute('data-state', 'free');

    await uiLoad(page, { number: id, barcode: `BC-${id}`, item: 'Copper pipe', qty: '25', cell });

    // Success is communicated, and the details dialog shows what was stored.
    await expect(page.getByTestId('notice')).toContainText(`Pallet ${id} loaded to ${cell}`);
    const details = page.getByTestId('pallet-details');
    await expect(details).toContainText(id);
    await expect(details).toContainText('Copper pipe');
    await expect(details).toContainText('25');
    await page.getByRole('button', { name: 'Close' }).click();

    // Occupied is shown by text as well as colour.
    const tile = page.getByTestId(`cell-${cell}`);
    await expect(tile).toHaveAttribute('data-state', 'occupied');
    await expect(tile).toContainText('Occupied');

    // The API agrees (state lives in the database, not the browser).
    const stored = await (await apiAs(request, 'technician', 'get', `/api/locations/${cell}/`)).json();
    expect(stored.state).toBe('occupied');
    expect(stored.pallet.pallet_number).toBe(id);

    // Unload needs an explicit confirmation step.
    await tile.click();
    await page.getByRole('button', { name: 'Unload', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('returns to A1');
    await page.getByRole('button', { name: 'Confirm unload' }).click();
    await expect(page.getByTestId('notice')).toContainText('Location is now free');
    await expect(tile).toHaveAttribute('data-state', 'free');
    await expect(tile).toContainText('Free');
  });

  test('required fields and quantity are validated before anything is sent', async ({ page, request }) => {
    await signedIn(page, request, 'technician');
    await page.getByTestId('open-load').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Quantity').fill('0');
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByText('Whole number from 1 to 10000')).toBeVisible();
    await expect(dialog.getByText('Choose a free location')).toBeVisible();
    await expect(dialog.getByText('Required').first()).toBeVisible();
    await expect(dialog).toBeVisible(); // still open, nothing was loaded
  });

  test('bad identifiers and out-of-range quantities are explained in the form', async ({ page, request }) => {
    await signedIn(page, request, 'technician');
    await page.getByTestId('open-load').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Pallet number').fill('bad id!');
    await dialog.getByLabel('Barcode').fill('-starts-with-dash');
    await dialog.getByLabel('Item / product name').fill('x');
    await dialog.getByLabel('Quantity').fill('10001');
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByText('Letters, digits, . _ - only')).toHaveCount(2);
    await expect(dialog.getByText('Whole number from 1 to 10000')).toBeVisible();
    await dialog.getByLabel('Quantity').fill('1.5');
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByText('Whole number from 1 to 10000')).toBeVisible();
  });

  test('map shows which pallet is in each occupied cell at a glance', async ({ page, request }) => {
    const [cell] = await freeCells(request, 1);
    const { id } = await apiLoad(request, cell);
    await signedIn(page, request, 'auditor');
    await expect(page.getByTestId(`pallet-in-${cell}`)).toHaveText(id);
  });

  test('server rejects a duplicate pallet number and the dialog explains why', async ({ page, request }) => {
    const [first, second] = await freeCells(request, 2);
    const { id } = await apiLoad(request, first);
    await signedIn(page, request, 'technician');

    await uiLoad(page, { number: id, barcode: uniq('BC'), item: 'Dup', qty: '1', cell: second });

    await expect(page.getByRole('dialog').getByText('already in the warehouse')).toBeVisible();
    await expect(page.getByTestId(`cell-${second}`)).toHaveAttribute('data-state', 'free');
  });

  test('loading a location that someone else just filled fails cleanly (409)', async ({ page, request }) => {
    const [cell] = await freeCells(request, 1);
    await signedIn(page, request, 'technician');

    // Fill the dialog, then another session grabs the same cell before we submit.
    const id = uniq();
    await page.getByTestId('open-load').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Pallet number').fill(id);
    await dialog.getByLabel('Barcode').fill(`BC-${id}`);
    await dialog.getByLabel('Item / product name').fill('Late arrival');
    await dialog.getByLabel('Quantity').fill('4');
    await dialog.getByTestId('load-location').click();
    await page.getByTestId(`load-option-${cell}`).click();
    await apiLoad(request, cell);

    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(page.getByTestId('load-error')).toContainText(`${cell} is already occupied`);
    // Nothing was overwritten: the cell still holds the other session's pallet.
    const stored = await (await apiAs(request, 'technician', 'get', `/api/locations/${cell}/`)).json();
    expect(stored.pallet.pallet_number).not.toBe(id);
  });

  test('API rules: occupied, transfer point, unknown cell, empty unload', async ({ request }) => {
    const [cell, other] = await freeCells(request, 2);
    await apiLoad(request, cell);
    const body = (location: string) => ({
      pallet_number: uniq(), barcode: uniq('BC'), item_name: 'x', quantity: 1, location,
    });
    const post = (data: object) => apiAs(request, 'technician', 'post', '/api/pallets/load/', data);

    expect((await post(body(cell))).status()).toBe(409);
    expect((await post(body('A1'))).status()).toBe(400);
    expect((await post(body('Z9'))).status()).toBe(400);
    expect((await post({ ...body(other), quantity: -5 })).status()).toBe(400);
    expect((await apiAs(request, 'technician', 'post', `/api/locations/${other}/unload/`)).status()).toBe(409);
    expect((await apiAs(request, 'technician', 'post', '/api/locations/A1/unload/')).status()).toBe(400);
  });
});
