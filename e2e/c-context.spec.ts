import { routeSampleCatalog } from './fixtures/routeSampleCatalog';
import { expect, test } from '@playwright/test';
import type { Point, ProjectDocument } from '../src/domain';
import { mmToMeters } from '../src/domain';

type PlanAccess = {
  getDocument(): ProjectDocument;
  worldToScreen(point: Point): Point;
};

test('locks and hides furniture from the 3D-only workspace and shows it again from the object list', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Диван', exact: true }).click();
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const sofa = await page.evaluate(() => {
    const plan = window.__mebliarnyk as unknown as PlanAccess;
    return Object.values(plan.getDocument().furniture)[0];
  });
  if (!sofa) throw new Error('Missing test sofa');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.getByTestId('scene3d').locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Згори', exact: true }).click();
  await page.waitForFunction(() => window.__sceneReview?.inspect().ready);
  const position = await page.evaluate((point) => window.__sceneReview?.project(point), [
    mmToMeters(sofa.position.x),
    mmToMeters(sofa.heightMm / 2),
    mmToMeters(sofa.position.y),
  ] as [number, number, number]);
  if (!position) throw new Error('Missing projected furniture position');
  const menu = page.getByRole('dialog', { name: 'Дії з об’єктом' });
  const open = () => page.mouse.click(position.x, position.y, { button: 'right' });
  await open();
  await menu.getByRole('button', { name: 'Заблокувати' }).click();
  await open();
  await expect(menu.getByRole('button', { name: 'Повернути на 90°' })).toBeDisabled();
  await menu.getByRole('button', { name: 'Приховати' }).click();
  await open();
  await expect(menu).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await open();
  await expect(menu.getByRole('button', { name: 'Розблокувати' })).toBeVisible();
  await menu.getByRole('button', { name: 'Приховати' }).click();
  await page.getByRole('button', { name: /Диван.*Приховано/ }).click();
  await page.getByRole('button', { name: 'Показати предмет' }).click();
  await open();
  await menu.getByRole('button', { name: 'Розблокувати' }).click();
  await open();
  await expect(menu.getByRole('button', { name: 'Повернути на 90°' })).toBeEnabled();
});

test('uses 3D hit coordinates for room actions and wall splitting', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const screen = (point: Point) =>
    page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), point);
  await page.getByRole('button', { name: 'Кімната', exact: true }).click();
  const start = await screen({ x: 0, y: 0 });
  const end = await screen({ x: 3600, y: 4200 });
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();

  await page.getByRole('button', { name: '3D', exact: true }).click();
  await page.getByRole('button', { name: 'Згори', exact: true }).click();
  await page.waitForFunction(() => window.__sceneReview?.inspect().ready);
  async function click(point: [number, number, number]) {
    const position = await page.evaluate((p) => window.__sceneReview?.project(p), point);
    if (!position) throw new Error('Missing projected position');
    await page.mouse.click(position.x, position.y, { button: 'right' });
  }
  const menu = page.getByRole('dialog', { name: 'Дії з об’єктом' });
  await click([1.8, 0, 2.1]);
  await expect(menu.getByRole('button', { name: 'Матеріал підлоги' })).toBeVisible();
  await page.keyboard.press('Escape');
  await click([1.8, 1.35, 0]);
  await menu.getByRole('button', { name: 'Розрізати тут' }).click();
  await expect(menu).toHaveCount(0);
});

test('opens furniture actions at the pointer and rotates the picked item with undo', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Диван', exact: true }).click();
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const before = await page.evaluate(() => {
    const plan = window.__mebliarnyk as unknown as PlanAccess;
    const item = Object.values(plan.getDocument().furniture)[0];
    if (!item) throw new Error('Missing test furniture');
    return { id: item.id, angle: item.rotationDeg, point: plan.worldToScreen(item.position) };
  });
  await page.mouse.click(before.point.x, before.point.y, { button: 'right' });
  const menu = page.getByRole('dialog', { name: 'Дії з об’єктом' });
  await menu.getByRole('button', { name: 'Повернути на 90°' }).click();
  const angle = () =>
    page.evaluate((id) => {
      const plan = window.__mebliarnyk as unknown as PlanAccess;
      return plan.getDocument().furniture[id]?.rotationDeg;
    }, before.id);
  await expect.poll(angle).toBe((before.angle + 90) % 360);
  await expect(menu).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect.poll(angle).toBe(before.angle);
  await page.mouse.click(before.point.x, before.point.y, { button: 'right' });
  await menu.getByRole('button', { name: 'Заблокувати' }).click();
  await expect(page.getByLabel('Поворот, °')).toBeDisabled();
  await page.mouse.click(before.point.x, before.point.y, { button: 'right' });
  await menu.getByRole('button', { name: 'Розблокувати' }).click();
  await expect(page.getByLabel('Поворот, °')).toBeEnabled();
});

test('changes a room finish and replaces a table with a compatible catalog product', async ({
  page,
}) => {
  await routeSampleCatalog(page);
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const screen = (point: Point) =>
    page.evaluate((p) => (window.__mebliarnyk as unknown as PlanAccess).worldToScreen(p), point);
  const read = () =>
    page.evaluate(() => (window.__mebliarnyk as unknown as PlanAccess).getDocument());
  await page.getByRole('button', { name: 'Кімната', exact: true }).click();
  const start = await screen({ x: 0, y: 0 });
  const end = await screen({ x: 3400, y: 3600 });
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
  const room = (await read()).rooms;
  const roomId = Object.keys(room)[0];
  if (!roomId) throw new Error('Missing test room');
  const center = await screen({ x: 1700, y: 1800 });
  await page.mouse.click(center.x, center.y, { button: 'right' });
  const menu = page.getByRole('dialog', { name: 'Дії з об’єктом' });
  await menu.getByRole('button', { name: 'Матеріал підлоги' }).click();
  await menu.getByLabel('Матеріал підлоги').selectOption('stone-tiles');
  await menu.getByRole('button', { name: 'Застосувати' }).click();
  await expect.poll(async () => (await read()).rooms[roomId]?.floorMaterialId).toBe('stone-tiles');

  await page.getByRole('button', { name: 'Стіл', exact: true }).click();
  const table = Object.values((await read()).furniture)[0];
  if (!table) throw new Error('Missing test table');
  const item = await screen(table.position);
  await page.mouse.click(item.x, item.y, { button: 'right' });
  await menu.getByRole('button', { name: 'Замінити товар' }).click();
  await menu.getByLabel('Товар').selectOption({ label: 'Столик LACK' });
  await menu.getByRole('button', { name: 'Замінити', exact: true }).click();
  await expect
    .poll(async () => (await read()).furniture[table.id])
    .toMatchObject({
      name: 'Столик LACK',
      position: table.position,
      widthMm: 550,
    });
});
