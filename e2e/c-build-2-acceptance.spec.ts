import { routeSampleCatalog } from './fixtures/routeSampleCatalog';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

const read = (page: Page) =>
  page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function exportProject(page: Page) {
  const download = page.waitForEvent('download');
  await button(page, 'Експорт').click();
  const path = await (await download).path();
  const text = await readFile(path, 'utf8');
  return { path, data: JSON.parse(text) as unknown };
}

test('recognizes a plan, prices a sample product and restores a portable design variant', async ({
  page,
  browser,
  baseURL,
}) => {
  await routeSampleCatalog(page);
  await page.goto('/');
  await button(page, 'Завантажити план з картинки').click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Missing 2D canvas');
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
    buffer: Buffer.from(png, 'base64'),
  });
  await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();
  const screen = (x: number, y: number) =>
    page.evaluate((point) => window.__mebliarnyk.worldToScreen(point), { x, y });
  for (const x of [250, 3250]) {
    const point = await screen(x, 250);
    await page.mouse.click(point.x, point.y);
  }
  await page.getByLabel('Реальна довжина, см').fill('600');
  await button(page, 'Застосувати').click();
  await button(page, 'Розпізнати план').click();
  const recognition = page.getByRole('dialog', { name: 'Розпізнавання плану' });
  await expect(recognition.getByRole('img')).toBeVisible();
  await recognition.getByRole('slider').fill('0');
  await recognition.getByRole('button', { name: 'Застосувати' }).click();
  await expect(recognition).toBeHidden();
  const recognized = await read(page);
  expect(Object.keys(recognized.walls)).toHaveLength(4);
  expect(Object.keys(recognized.rooms)).toHaveLength(1);
  expect(Object.values(recognized.openings)).toMatchObject([{ kind: 'window' }]);

  await button(page, 'Облаштування').click();
  await button(page, 'Каталог').click();
  await page.getByLabel('Пошук товарів').fill('BILLY');
  const card = page.locator('.catalog article').filter({
    has: page.getByRole('button', { name: 'Додати Стелаж BILLY', exact: true }),
  });
  const plan = page.getByTestId('editor2d');
  const bounds = await plan.boundingBox();
  if (!bounds) throw new Error('Missing plan bounds');
  const point = await screen(2600, 2100);
  await card.dragTo(plan, {
    targetPosition: { x: point.x - bounds.x, y: point.y - bounds.y },
  });
  await expect
    .poll(async () => Object.values((await read(page)).furniture))
    .toMatchObject([
      { product: { productId: '00263850', unitPriceMinor: 249900, currency: 'UAH' } },
    ]);
  await expect(page.getByRole('region', { name: 'Кошторис' })).toContainText(/2\s?499/);
  const original = await read(page);
  const [item] = Object.values(original.furniture);
  const [underlay] = Object.values(original.underlays);
  if (!item || !underlay) throw new Error('Missing product or underlay');

  const tabs = page.getByRole('tab');
  await tabs.first().click({ button: 'right' });
  await button(page, 'Дублювати як варіант').click();
  await expect(tabs).toHaveCount(2);
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
  const variant = await read(page);
  expect(variant.id).not.toBe(original.id);
  expect(variant.furniture).toEqual(original.furniture);
  const objects = page.getByRole('region', { name: 'Об’єкти на плані' });
  await objects.getByRole('button', { name: /Стелаж BILLY/ }).click();
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await read(page)).furniture).toEqual({});
  await tabs.first().click();
  await expect
    .poll(() => read(page))
    .toMatchObject({ id: original.id, furniture: { [item.id]: item } });
  await page.reload();
  await expect(tabs).toHaveCount(2);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await tabs.last().click();
  await page.waitForFunction(() => '__mebliarnyk' in window);
  await expect.poll(async () => (await read(page)).id).toBe(variant.id);
  expect((await read(page)).furniture).toEqual({});
  await tabs.first().click();
  await expect.poll(() => read(page)).toMatchObject({ id: original.id });

  const exported = await exportProject(page);
  const assets = { [underlay.blobId]: { mime: 'image/png', dataBase64: png } };
  expect(exported.data).toMatchObject({ assets });

  const clean = await browser.newContext({ baseURL });
  try {
    const imported = await clean.newPage();
    await imported.goto('/');
    await imported.getByLabel('Файл проєкту').setInputFiles(exported.path);
    await button(imported, 'Імпортувати').click();
    await expect(imported.getByRole('tab')).toHaveCount(2);
    await imported.waitForFunction(() => '__mebliarnyk' in window);
    const portable = ({ id, furniture, walls, rooms, openings, underlays }: ProjectDocument) =>
      JSON.stringify({ id, furniture, walls, rooms, openings, underlays });
    await expect
      .poll(async () => JSON.parse(portable(await read(imported))) as unknown)
      .toEqual(JSON.parse(portable(original)) as unknown);
    expect((await exportProject(imported)).data).toMatchObject({ assets });
  } finally {
    await clean.close();
  }
});
