import { test, expect } from '@playwright/test';
test('measurements accept arithmetic, units and one undo per drag', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Диван', exact: true }).click();
  const field = page.getByLabel('Ширина, см');
  for (const [input, expected] of [
    ['120+15', '135'],
    ['3,6 м', '360'],
    ['2400 мм', '240'],
    ['2155 мм', '215,5'],
  ] as const) {
    await field.fill(input);
    await field.press('Enter');
    await expect(field).toHaveValue(expected);
  }
  await field.press('Alt+ArrowDown');
  await expect(field).toHaveValue('215,4');
  await field.press('Escape');
  await field.press('Shift+ArrowUp');
  await expect(field).toHaveValue('225,5');
  await field.press('Escape');
  await expect(field).toHaveValue('215,5');
  const label = page.getByText('Ширина, см', { exact: true });
  const box = await label.boundingBox();
  if (!box) throw Error('Missing scrub handle');
  const drag = async () => {
    await page.mouse.move(box.x + 6, box.y + 4);
    await page.mouse.down();
    await page.mouse.move(box.x + 26, box.y + 4, { steps: 4 });
  };
  await drag();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(field).toHaveValue('215,5');
  await drag();
  await page.mouse.up();
  await expect(field).toHaveValue('235,5');
  await page.getByRole('button', { name: 'Скасувати дію' }).click();
  await expect(field).toHaveValue('215,5');
});
