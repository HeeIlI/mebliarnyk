/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

for (const [width, height] of [
  [1280, 720],
  [1920, 1080],
] as const) {
  test(`compact rail makes room for the plan at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const plan = page.getByTestId('editor2d');
    await expect(plan).toBeVisible();
    const bounds = await plan.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(width - 56 - 280 - 8);
    const rail = page.getByRole('complementary', { name: 'Інструменти' });
    await expect(rail).toHaveCSS('width', '56px');
    await expect(page.getByRole('toolbar')).toHaveCSS('height', '44px');
    for (const name of ['Вибір', 'Стіна', 'Кімната', 'Двері', 'Вікно', 'Проріз', 'Лінійка']) {
      const control = rail.getByRole('button', { name, exact: true });
      await expect(control).toBeInViewport({ ratio: 1 });
      await expect(control).toHaveAttribute('aria-keyshortcuts', /[A-Z]/);
    }
    await page.getByRole('button', { name: '2D + 3D', exact: true }).click();
    for (const control of [
      plan,
      page.getByLabel('Полотно 3D'),
      page.getByRole('group', { name: 'Поверхи' }),
      page.getByRole('button', { name: 'Експорт' }),
      page.getByRole('button', { name: 'Вмістити весь план' }),
    ]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      await control.click({ trial: true });
    }
    const split = page.getByRole('separator', { name: 'Ширина плану' });
    await split.press('ArrowRight');
    await expect(split).toHaveAttribute('aria-valuenow', '55');
    await expect(plan).toHaveCSS('width', /px$/);
    expect((await plan.boundingBox())?.width).toBeGreaterThan((width - 352) / 2);
  });
}

test('resizes the inspector independently and keeps export accessible in a narrow window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1152, height: 648 });
  await page.goto('/');
  await expect(page.getByText(/1280/)).toBeVisible();
  await page.getByRole('button', { name: 'Експорт' }).click({ trial: true });
  const panel = page.getByRole('complementary', { name: 'Панелі проєкту' });
  const handle = page.getByRole('separator', { name: 'Ширина інспектора' });
  await expect(panel).toHaveCSS('width', '280px');
  await handle.press('ArrowLeft');
  await expect(handle).toBeFocused();
  await expect(handle).toHaveCSS('outline-style', 'solid');
  await expect(panel).toHaveCSS('width', '290px');
  await handle.press('Home');
  await expect(panel).toHaveCSS('width', '240px');
  await handle.press('End');
  await expect(panel).toHaveCSS('width', '420px');
  await handle.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', '420');
  const grip = await handle.boundingBox();
  if (!grip) throw new Error('Missing inspector grip');
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 120);
  await page.mouse.down();
  await page.mouse.move(grip.x + 240, grip.y + 120);
  await page.mouse.up();
  await expect(panel).toHaveCSS('width', '240px');
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByText(/1280/)).toBeHidden();
});

test('draws a room and places a door from the rail with contextual options', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const tool = (name: string) =>
    page.getByRole('group', { name: 'Інструменти режиму' }).getByRole('button', { name });
  const point = (x: number, y: number) =>
    page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), { x, y });
  const project = () =>
    page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);
  await tool('Кімната').click();
  const start = await point(0, 0);
  const end = await point(4000, 3500);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
  expect(Object.keys((await project()).rooms)).toHaveLength(1);
  await tool('Двері').click();
  await page.getByRole('button', { name: 'Міжкімнатні 80 см' }).click();
  const door = await point(2000, 0);
  await page.mouse.click(door.x, door.y);
  expect(Object.values((await project()).openings)).toMatchObject([{ kind: 'door', widthMm: 900 }]);
  await page.keyboard.press('Control+z');
  expect(Object.keys((await project()).openings)).toHaveLength(0);
  expect(Object.keys((await project()).rooms)).toHaveLength(1);
});
