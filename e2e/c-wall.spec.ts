import { expect, test, type Page } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

const read = (page: Page) =>
  page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);
const properties = (page: Page) => page.getByRole('region', { name: 'Властивості' });
const length = (page: Page) => properties(page).getByLabel('Довжина, см');
async function click(page: Page, x: number, y: number) {
  const point = await page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), { x, y });
  await page.mouse.click(point.x, point.y);
}
async function line(page: Page, end: number, y: number) {
  await page.keyboard.press('w');
  await click(page, 500, y);
  await click(page, end, y);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}
async function endpoints(page: Page) {
  const doc = await read(page);
  const wall = Object.values(doc.walls)[0];
  if (!wall) throw Error('Missing wall');
  return [wall.startNodeId, wall.endNodeId].map((id) => doc.nodes[id]?.position.x);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  await line(page, 3500, 1500);
  await click(page, 1200, 1500);
  await expect(length(page)).toHaveValue('300');
});

test('keeps the wall anchor, rejects invalid lengths inline and undoes each edit once', async ({
  page,
}) => {
  const field = length(page);
  const initial = await read(page);
  await field.fill('4');
  await field.press('Enter');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(properties(page).getByRole('alert')).toContainText('5 см');
  expect(await read(page)).toEqual(initial);
  for (const [anchor, expression, expected] of [
    ['start', '120+15', [500, 1850]],
    ['center', '3,6 м', [200, 3800]],
    ['end', '2400 мм', [1100, 3500]],
  ] as const) {
    await properties(page).getByLabel('Якір').selectOption(anchor);
    await field.fill(expression);
    await field.press('Enter');
    await expect.poll(() => endpoints(page)).toEqual(expected);
    await expect(properties(page).getByRole('alert')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect.poll(() => endpoints(page)).toEqual([500, 3500]);
    await expect(field).toHaveValue('300');
  }
});

test('wall changes stay local until committed and selection discards drafts', async ({ page }) => {
  const field = length(page);
  await field.press('ArrowUp');
  await field.press('Shift+ArrowUp');
  await field.press('Alt+ArrowDown');
  await expect(field).toHaveValue('310,9');
  expect(await endpoints(page)).toEqual([500, 3500]);
  await field.press('Escape');
  await expect(field).toHaveValue('300');

  const label = properties(page).getByText('Довжина, см', { exact: true });
  const rect = await label.boundingBox();
  if (!rect) throw Error('Missing length scrubber');
  await page.mouse.move(rect.x + 10, rect.y + 6);
  await page.mouse.down();
  await page.mouse.move(rect.x + 30, rect.y + 6, { steps: 8 });
  expect(await endpoints(page)).toEqual([500, 3500]);
  await page.mouse.up();
  await expect.poll(() => endpoints(page)).toEqual([500, 3700]);
  await page.getByRole('button', { name: 'Скасувати дію' }).click();
  expect(await endpoints(page)).toEqual([500, 3500]);

  await line(page, 2500, 2800);
  await click(page, 1200, 1500);
  await field.fill('400');
  await click(page, 1000, 2800);
  await expect(field).toHaveValue('200');
  await click(page, 1200, 1500);
  await expect(field).toHaveValue('300');
});

test('changes wall properties and restores level height inheritance', async ({ page }) => {
  const panel = properties(page);
  const wall = async () => Object.values((await read(page)).walls)[0];
  const inherited = panel.getByLabel('За поверхом');
  await expect(inherited).toBeChecked();
  await inherited.uncheck();
  const height = panel.getByLabel('Висота, см');
  await height.fill('2,4 м');
  await height.press('Enter');
  await expect.poll(async () => (await wall())?.heightMm).toBe(2400);
  await inherited.check();
  await expect.poll(async () => (await wall())?.heightMm).toBeUndefined();
  await expect(height).toBeDisabled();
  const thickness = panel.getByLabel('Товщина, см');
  await thickness.fill('155 мм');
  await thickness.press('Enter');
  await panel.getByLabel('Роль стіни').selectOption('user-marked-partition');
  await panel.getByLabel('Оздоблення праворуч').selectOption('clay-plaster');
  await panel.getByLabel('Оздоблення ліворуч').selectOption('white-plaster-02');
  await expect.poll(wall).toMatchObject({
    thicknessMm: 155,
    role: 'user-marked-partition',
    finishPos: 'clay-plaster',
    finishNeg: 'white-plaster-02',
  });
  await panel.getByLabel('Оздоблення праворуч').selectOption('');
  await expect.poll(async () => (await wall())?.finishPos).toBeUndefined();
  await panel.getByLabel('Тип стіни').selectOption('separator');
  await expect.poll(async () => (await wall())?.kind).toBe('separator');
  await page.getByRole('button', { name: 'Скасувати дію' }).click();
  await expect.poll(async () => (await wall())?.kind).toBe('wall');
});

test('the extended section of a wall is pickable in both views', async ({ page }) => {
  await page.getByRole('button', { name: '2D + 3D', exact: true }).click();
  await page.getByRole('button', { name: 'Згори', exact: true }).click();
  await page.waitForFunction(() => window.__sceneReview?.inspect().ready);
  const wallId = Object.keys((await read(page)).walls)[0];
  const frame = () => page.evaluate(() => window.__sceneStats?.().frame ?? 0);
  const before = await frame();
  await length(page).fill('420');
  await length(page).press('Enter');
  await expect.poll(() => endpoints(page)).toEqual([500, 4700]);
  await expect.poll(frame).toBeGreaterThan(before);
  await page.keyboard.press('Escape');
  await expect(length(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Вмістити весь план' }).click();
  await click(page, 4000, 1500);
  await expect(length(page)).toHaveValue('420');
  await page.keyboard.press('Escape');
  await expect(length(page)).toHaveCount(0);
  const hit = await page.evaluate(() => window.__sceneReview?.project([4, 1.35, 1.5]));
  if (!hit) throw Error('Missing 3D projection');
  await page.mouse.click(hit.x, hit.y);
  await expect
    .poll(() => page.evaluate(() => window.__sceneReview?.inspect().selection))
    .toEqual([wallId]);
  await expect(length(page)).toHaveValue('420');
});
