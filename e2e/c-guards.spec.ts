/// <reference lib="dom" />
import { test, expect } from '@playwright/test';

test('closes the context menu when leaving its level', async ({ page }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Відкрити приклад').click();
  await button('Імпортувати').click();
  await page
    .getByRole('region', { name: 'Об’єкти на плані' })
    .getByRole('button', { name: /^Диван/ })
    .click();
  await page.getByLabel('Полотно 2D', { exact: true }).press('Shift+F10');
  const menu = page.getByRole('dialog', { name: 'Дії з об’єктом' });
  await expect(menu).toBeVisible();
  await page.keyboard.press('PageUp');
  await expect(menu).toHaveCount(0);
});

test('mixed selection cannot rotate or delete a subset', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Відкрити приклад' }).click();
  await page.getByRole('button', { name: 'Імпортувати' }).click();
  const list = page.getByRole('region', { name: 'Об’єкти на плані' });
  await list.getByRole('button', { name: /^Диван/ }).click();
  await list.getByRole('button', { name: /^Кухня-вітальня/ }).click({ modifiers: ['Shift'] });
  const read = () => page.evaluate(() => window.__mebliarnyk.getDocument());
  const before = await read();
  await page.keyboard.press('r');
  await page.keyboard.press('Delete');
  expect(await read()).toEqual(before);
});
