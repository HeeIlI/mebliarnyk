import { expect, test } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

test('Build 2 starts a new project and calibrates the plan from the empty editor', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Новий проєкт').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Створити', exact: true }).click();

  const chooser = page.waitForEvent('filechooser');
  await button('Завантажити план з картинки').click();
  await (await chooser).setFiles('fixtures/plans/synthetic-01.png');
  await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();

  const readPlan = () =>
    page.evaluate(() => {
      const doc = window.__mebliarnyk.getDocument() as unknown as ProjectDocument;
      return Object.values(doc.underlays);
    });
  const [plan] = await readPlan();
  if (!plan) throw new Error('Expected an uploaded plan');
  expect(plan).toMatchObject({ name: 'synthetic-01.png', widthPx: 400, heightPx: 300 });

  // The upper wall spans 300 pixels between its centreline corners.
  for (const x of [50, 350]) {
    const point = await page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), {
      x: plan.origin.x + x * plan.mmPerPx,
      y: plan.origin.y + 50 * plan.mmPerPx,
    });
    await page.mouse.click(point.x, point.y);
  }
  await page.getByLabel('Реальна довжина, см').fill('600');
  await button('Застосувати').click();
  await expect.poll(async () => (await readPlan())[0]?.mmPerPx).toBeCloseTo(20, 1);
  const calibrated = await readPlan();
  await expect(page.getByText('Збережено', { exact: true }).first()).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => '__mebliarnyk' in window);
  await expect.poll(readPlan).toEqual(calibrated);
});
