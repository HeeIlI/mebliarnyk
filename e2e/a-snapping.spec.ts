import { test, expect } from '@playwright/test';
import type { ProjectDocument, Point } from '../src/domain';
type Hook = { getDocument: () => ProjectDocument; worldToScreen: (p: Point) => Point };
test('box-selects three chairs, spaces them and reverses the distribution in one step', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const read = () =>
    page.evaluate(() =>
      Object.values((window.__mebliarnyk as unknown as Hook).getDocument().furniture),
    );
  const screen = (p: Point) =>
    page.evaluate((q) => (window.__mebliarnyk as unknown as Hook).worldToScreen(q), p);
  const drag = async (a: Point, b: Point) => {
    const start = await screen(a),
      end = await screen(b);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 5 });
    await page.mouse.up();
  };
  for (const x of [600, 1550, 3500]) {
    await page.getByRole('button', { name: 'Стілець', exact: true }).click();
    const item = (await read()).at(-1);
    if (!item) throw Error();
    await drag(item.position, { x, y: 2000 });
  }
  const before = await read();
  await drag({ x: 100, y: 1400 }, { x: 3900, y: 2600 });
  await page.getByRole('button', { name: 'Розподілити по X' }).click();
  const xs = (await read()).map((f) => f.position.x).sort((a, b) => a - b);
  expect(xs[1]).toBe(Math.round(((xs[0] ?? 0) + (xs[2] ?? 0)) / 2));
  await page.keyboard.press('Control+z');
  expect(await read()).toEqual(before);
});
