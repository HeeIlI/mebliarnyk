import { expect, test } from '@playwright/test';
import type { Point, ProjectDocument } from '../src/domain';

type PlanHook = {
  worldToScreen(point: Point): Point;
  getDocument(): ProjectDocument;
};

test('copies the outline to a new level and supports ceiling zones and four spotlights', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const read = () =>
    page.evaluate(() => (window.__mebliarnyk as unknown as PlanHook).getDocument());
  const screen = (point: Point) =>
    page.evaluate((p) => (window.__mebliarnyk as unknown as PlanHook).worldToScreen(p), point);
  const drag = async (a: Point, b: Point) => {
    const start = await screen(a);
    const end = await screen(b);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await page.mouse.up();
  };
  if (!Object.keys((await read()).rooms).length) {
    await page.getByRole('button', { name: 'Кімната', exact: true }).click();
    await drag({ x: 0, y: 0 }, { x: 3600, y: 4200 });
  }
  const initial = await read();
  const first = Object.keys(initial.levels)[0];
  const room = Object.values(initial.rooms)[0];
  if (!first || !room) throw new Error('Expected the first level and a room');
  const corner = initial.nodes[room.nodeIds[0] ?? '']?.position;
  if (!corner) throw new Error('Expected room corner');

  const levels = page.getByLabel('Активний поверх');
  await page.getByRole('button', { name: 'Додати поверх' }).click();
  const create = page.getByRole('dialog', { name: 'Новий поверх' });
  await create.getByLabel('Копіювати на новий поверх').selectOption('outline');
  await create.getByRole('button', { name: 'Створити поверх' }).click();
  const second = await levels.inputValue();
  expect(second).not.toBe(first);
  expect(
    Object.values((await read()).walls).filter((wall) => wall.levelId === second),
  ).toHaveLength(room.nodeIds.length);
  await levels.selectOption(first);
  await page.getByRole('button', { name: 'План стелі' }).click();
  await page.getByRole('button', { name: 'Короб', exact: true }).click();
  await drag({ x: corner.x + 450, y: corner.y + 450 }, { x: corner.x + 1500, y: corner.y + 1500 });
  expect(Object.values((await read()).ceilingZones)).toMatchObject([
    { roomId: room.id, dropMm: 150 },
  ]);

  await page.getByLabel('Світильник').selectOption('lamp-spot');
  for (const x of [750, 950, 1150, 1350]) {
    const point = await screen({ x: corner.x + x, y: corner.y + 900 });
    await page.mouse.click(point.x, point.y);
  }
  const spots = async () =>
    Object.values((await read()).furniture).filter(
      (item) =>
        item.categoryId === 'lamp-spot' && item.mount === 'ceiling' && item.levelId === first,
    );
  expect(await spots()).toHaveLength(4);
  for (const count of [3, 2, 1, 0]) {
    await page.keyboard.press('Control+z');
    expect(await spots()).toHaveLength(count);
  }
  await page.keyboard.press('Control+z');
  expect((await read()).ceilingZones).toEqual(initial.ceilingZones);
});
