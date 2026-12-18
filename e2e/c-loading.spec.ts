import { test, expect } from '@playwright/test';

test('loads dialogs, catalog and budget only on first use', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(r.url());
  });
  await page.goto('/');
  await expect(page.getByTestId('editor2d').locator('canvas').first()).toBeVisible();
  const loaded = (name: string) => scripts.some((s) => s.includes('/assets/' + name + '-'));
  for (const name of ['Dialogs', 'catalog', 'Budget']) expect(loaded(name)).toBe(false);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Гарячі клавіші').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(loaded('Dialogs')).toBe(true);
  await page.keyboard.press('Escape');
  await button('Каталог').click();
  await expect(page.locator('.catalog article').first()).toBeVisible();
  expect(loaded('catalog')).toBe(true);
  expect(loaded('Budget')).toBe(false);
  await button('Бібліотека').click();
  await button('Диван').click();
  await expect(page.getByText('Ціна невідома', { exact: true })).toBeVisible();
  expect(loaded('Budget')).toBe(true);
});
