/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';
import type { Point, ProjectDocument } from '../src/domain';

type PlanHook = {
  worldToScreen(point: Point): Point;
  getDocument(): ProjectDocument;
  roomAreas(): Record<string, number>;
};

async function point(page: Page, world: Point) {
  return page.evaluate((p) => (window.__mebliarnyk as unknown as PlanHook).worldToScreen(p), world);
}

async function click(page: Page, world: Point) {
  const { x, y } = await point(page, world);
  await page.mouse.click(x, y);
}

async function structure(page: Page) {
  return page.evaluate(() => {
    const hook = window.__mebliarnyk as unknown as PlanHook;
    const { nodes, walls, rooms } = hook.getDocument();
    return { nodes, walls, rooms, areas: Object.values(hook.roomAreas()).sort((a, b) => a - b) };
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
});

test('draws an L-shaped plan with a T partition and undoes a shared node drag', async ({
  page,
}) => {
  await page.keyboard.press('KeyW');
  for (const [x = 0, y = 0] of [
    [0, 0],
    [4000, 0],
    [4000, 2000],
    [2400, 2000],
    [2400, 4200],
    [0, 4200],
    [0, 0],
  ]) {
    await click(page, { x, y });
  }
  await expect.poll(async () => Object.keys((await structure(page)).rooms)).toHaveLength(1);
  await page.keyboard.press('KeyW');
  await click(page, { x: 0, y: 2400 });
  await click(page, { x: 2400, y: 2400 });
  await page.keyboard.press('Enter');
  const before = await structure(page);
  expect(before.areas).toEqual([3.91, 8.33]);

  await page.keyboard.press('Escape');
  await click(page, { x: 0, y: 3400 });
  const a = await point(page, { x: 0, y: 4200 });
  const b = await point(page, { x: 0, y: 4000 });
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  const after = await structure(page);
  expect(after.areas[0]).toBeLessThan(before.areas[0] ?? 0);
  expect(Object.keys(after.rooms).sort()).toEqual(Object.keys(before.rooms).sort());
  await page.keyboard.press('Control+z');
  expect(await structure(page)).toEqual(before);
  await page.keyboard.press('Control+y');
  expect(await structure(page)).toEqual(after);
});

test('keeps the typed segment length and discards cancelled polylines', async ({ page }) => {
  await page.keyboard.press('KeyW');
  await click(page, { x: 200, y: 200 });
  const cursor = await point(page, { x: 800, y: 200 });
  await page.mouse.move(cursor.x, cursor.y);
  await page.keyboard.type('120');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const first = await structure(page);
  expect(Object.values(first.nodes).map((node) => node.position)).toEqual(
    expect.arrayContaining([
      { x: 200, y: 200 },
      { x: 1400, y: 200 },
    ]),
  );
  expect(Object.keys(first.walls)).toHaveLength(1);

  await page.keyboard.press('KeyW');
  await click(page, { x: 200, y: 600 });
  await click(page, { x: 1400, y: 600 });
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  expect(await structure(page)).toEqual(first);
});
