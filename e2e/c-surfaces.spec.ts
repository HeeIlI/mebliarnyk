import { expect, test, type Page } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

const read = (page: Page) =>
  page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);
const properties = (page: Page) => page.getByRole('region', { name: 'Властивості' });
const undo = (page: Page) => page.getByRole('button', { name: 'Скасувати дію' }).click();

async function drag(page: Page, x: number, y: number, right: number, bottom: number) {
  const screen = (x: number, y: number) =>
    page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), { x, y });
  const start = await screen(x, y);
  const end = await screen(right, bottom);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  await page.getByRole('button', { name: 'Кімната', exact: true }).click();
  await drag(page, 0, 0, 3600, 4200);
  await expect(properties(page).getByLabel('Назва кімнати')).toHaveValue('Кімната 1');
});

test('room inspector measures the interior and edits room type, surfaces and ceiling height', async ({
  page,
}) => {
  const panel = properties(page);
  const room = async () => Object.values((await read(page)).rooms)[0];
  await expect(panel).toContainText('14,35 м²');
  await expect(panel).toContainText('15,2 м');
  await panel.getByLabel('Тип кімнати').selectOption('bedroom');
  await panel.getByLabel('Матеріал підлоги').selectOption('herringbone-parquet');
  await panel.getByLabel('Матеріал стін').selectOption('clay-plaster');
  await panel.getByLabel('Матеріал стелі').selectOption('white-plaster-02');
  const height = panel.getByLabel('Висота стелі, см');
  await height.fill('2,45 м');
  await height.press('Enter');
  await expect.poll(room).toMatchObject({
    type: 'bedroom',
    floorMaterialId: 'herringbone-parquet',
    wallMaterialId: 'clay-plaster',
    ceilingMaterialId: 'white-plaster-02',
    ceilingHeightMm: 2450,
  });
  await panel.getByRole('button', { name: 'За висотою поверху' }).click();
  await expect.poll(async () => (await room())?.ceilingHeightMm).toBeUndefined();
  await undo(page);
  await expect(height).toHaveValue('245');
  await height.fill('0');
  await height.press('Enter');
  await expect(height).toHaveAttribute('aria-invalid', 'true');
  expect((await room())?.ceilingHeightMm).toBe(2450);
  await height.press('Escape');
  await expect(height).toHaveValue('245');
  await panel.getByLabel('Матеріал стелі').selectOption('');
  await expect.poll(async () => (await room())?.ceilingMaterialId).toBeUndefined();
  await undo(page);
  await expect(panel.getByLabel('Матеріал стелі')).toHaveValue('white-plaster-02');
});

test('ceiling zone list selects distinct zones and commits validated drops, finishes and LED', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Стеля', exact: true }).click();
  await page.getByRole('button', { name: 'Короб', exact: true }).click();
  await drag(page, 500, 500, 1500, 1500);
  await drag(page, 1900, 1900, 3000, 3000);
  const zones = async () => Object.values((await read(page)).ceilingZones);
  expect(await zones()).toHaveLength(2);
  const row = (index: number) =>
    page.getByRole('button', { name: new RegExp('^Зона стелі ' + index) });
  await row(1).click();
  const panel = properties(page);
  const drop = panel.getByLabel('Опускання, см');
  await expect(drop).toHaveValue('15');
  const initial = await read(page);
  await drop.fill('151');
  await drop.press('Enter');
  await expect(panel.getByRole('alert')).toContainText('150 см');
  expect(await read(page)).toEqual(initial);
  await drop.fill('225 мм');
  await drop.press('Enter');
  await panel.getByLabel('Матеріал зони').selectOption('white-plaster-02');
  await panel.getByLabel('LED-стрічка').check();
  await expect.poll(zones).toMatchObject([
    { dropMm: 225, materialId: 'white-plaster-02', lightStrip: true },
    { dropMm: 150, lightStrip: false },
  ]);
  await undo(page);
  await expect
    .poll(zones)
    .toMatchObject([
      { dropMm: 225, materialId: 'white-plaster-02', lightStrip: false },
      { dropMm: 150 },
    ]);
  await row(2).click();
  await expect(drop).toHaveValue('15');
  await expect(panel.getByLabel('Матеріал зони')).toHaveValue('');
});
