import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
test('3D controls and PNG download work through the editor', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('3D').click();
  await button('Вигляд 3D').click({ timeout: 10000 });
  for (const label of ['Низькі', 'Вечір', 'Відчинені', 'Висока', 'Усі']) {
    await button(label).click();
    await expect(button(label)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.keyboard.press('Escape');
  await button('Рендер').click();
  const modal = page.getByRole('dialog', { name: 'Рендер' });
  await expect(modal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await button('Рендер').click();
  await modal.getByRole('combobox').selectOption('1280');
  const download = page.waitForEvent('download');
  await button('Зберегти PNG').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.png$/);
  const png = await readFile(await file.path());
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1280, 720]);
  await expect(modal).toBeHidden();
});
