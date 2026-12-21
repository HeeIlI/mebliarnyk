/// <reference lib="dom" />
import { test, expect } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

test('cancels recognition, previews a calibrated plan and applies selected geometry in one undo', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Завантажити план з картинки').click();
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error();
    ctx.fillRect(12, 12, 308, 8);
    ctx.fillRect(12, 212, 308, 8);
    for (const x of [13, 313]) ctx.fillRect(x, 16, 6, 200);
    ctx.clearRect(56, 12, 50, 8);
    for (const y of [14, 18]) ctx.fillRect(56, y, 50, 1);
    return canvas.toDataURL().split(',')[1] ?? '';
  });
  await page.locator('input[accept*="image/png"]').setInputFiles({
    name: 'plan.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  });
  await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();
  for (const x of [250, 3250]) {
    const p = await page.evaluate((x) => window.__mebliarnyk.worldToScreen({ x, y: 250 }), x);
    await page.mouse.click(p.x, p.y);
  }
  await page.getByLabel('Реальна довжина, см').fill('600');
  await button('Застосувати').click();
  const read = () =>
    page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);
  const initial = await read();
  const start = button('Розпізнати план');
  await expect(start).toBeVisible({ timeout: 3000 });
  const dialog = page.getByRole('dialog', { name: 'Розпізнавання плану' });
  await page.route('**/recognition-*.js', (route) => route.abort(), { times: 1 });
  await start.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByRole('button', { name: 'Скасувати' }).click();
  expect(await read()).toEqual(initial);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/recognition-*.js',
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  const loading = page.waitForRequest('**/recognition-*.js');
  await start.click();
  await loading;
  await expect(dialog.getByRole('progressbar')).toBeVisible();
  await dialog.getByRole('button', { name: 'Скасувати' }).click();
  release();
  await expect(dialog).toBeHidden();
  expect(await read()).toEqual(initial);
  await start.click();
  await expect(dialog.getByRole('img')).toBeVisible();
  expect(await read()).toEqual(initial);
  const windows = dialog.getByRole('checkbox', { name: /Вікна/ });
  await windows.uncheck();
  await expect(dialog.locator('svg line')).toHaveCount(4);
  await windows.check();
  await expect(dialog.locator('svg line')).toHaveCount(5);
  await dialog.getByRole('slider').fill('100');
  await expect(dialog.getByRole('button', { name: 'Застосувати' })).toBeDisabled();
  await dialog.getByRole('slider').fill('0');
  await dialog.getByRole('button', { name: 'Застосувати' }).click();
  await expect(dialog).toBeHidden();
  const after = await read();
  expect(Object.keys(after.rooms)).toHaveLength(1);
  expect(Object.keys(after.walls)).toHaveLength(4);
  expect(Object.values(after.openings)).toMatchObject([{ kind: 'window', widthMm: 1000 }]);
  await button('Скасувати дію').click();
  expect(await read()).toEqual({ ...initial, updatedAt: (await read()).updatedAt });
  await start.click();
  await windows.uncheck();
  await dialog.getByRole('checkbox', { name: /Кімнати/ }).uncheck();
  await dialog.getByRole('button', { name: 'Застосувати' }).click();
  const filtered = await read();
  expect(Object.keys(filtered.walls)).toHaveLength(4);
  expect(filtered.rooms).toEqual({});
  expect(filtered.openings).toEqual({});
});
