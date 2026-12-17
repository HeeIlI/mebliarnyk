/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';
import type { Point, ProjectDocument } from '../src/domain';

type PlanHook = {
  worldToScreen(point: Point): Point;
  getDocument(): ProjectDocument;
};
const screen = (page: Page, point: Point) =>
  page.evaluate((p) => (window.__mebliarnyk as unknown as PlanHook).worldToScreen(p), point);
const openings = (page: Page) =>
  page.evaluate(() => (window.__mebliarnyk as unknown as PlanHook).getDocument().openings);
async function click(page: Page, point: Point) {
  const p = await screen(page, point);
  await page.mouse.click(p.x, p.y);
}
async function drag(page: Page, start: Point, end: Point) {
  const a = await screen(page, start),
    b = await screen(page, end);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
}

test('places and flips a door, clamps a window and rejects an overlap before undo and redo', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  await page.keyboard.press('KeyW');
  for (const [x = 0, y = 0] of [
    [0, 0],
    [4000, 0],
    [4000, 3000],
    [0, 3000],
    [0, 0],
  ]) {
    await click(page, { x, y });
  }
  await page.keyboard.press('KeyD');
  await click(page, { x: 2000, y: 0 });
  await page.keyboard.press('Escape');
  await click(page, { x: 2000, y: 0 });
  await page.keyboard.press('KeyF');
  await page.keyboard.press('Shift+KeyF');
  expect(Object.values(await openings(page))).toMatchObject([
    { kind: 'door', door: { hinge: 'end', opensTo: 'neg' } },
  ]);

  await page.keyboard.press('KeyN');
  await click(page, { x: 850, y: 0 });
  await click(page, { x: 3250, y: 0 });
  await page.keyboard.press('Escape');
  const before = await openings(page);
  const firstWindow = Object.values(before).find((item) => item.kind === 'window');
  expect(firstWindow).toMatchObject({ offsetMm: 250 });
  if (!firstWindow) throw new Error('Expected the first window');
  await drag(page, { x: 850, y: 0 }, { x: 210, y: 0 });
  const clamped = await openings(page);
  expect(clamped[firstWindow.id]?.offsetMm).toBe(100);
  await drag(page, { x: 700, y: 0 }, { x: 3250, y: 0 });
  await expect(
    page.getByText('На цьому місці вже є інший отвір.', { exact: true }).first(),
  ).toBeVisible();
  expect(await openings(page)).toEqual(clamped);
  await page.keyboard.press('Control+z');
  expect(await openings(page)).toEqual(before);
  await page.keyboard.press('Control+y');
  expect(await openings(page)).toEqual(clamped);
});
