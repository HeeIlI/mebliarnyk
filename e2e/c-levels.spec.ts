import { expect, test } from '@playwright/test';

test('creates, switches, edits and removes a level from the workspace', async ({ page }) => {
  await page.goto('/');
  const levels = page.getByLabel('Активний поверх');
  const initial = await levels.inputValue();
  await page.getByRole('button', { name: 'Додати поверх', exact: true }).click();
  const create = page.getByRole('dialog', { name: 'Новий поверх' });
  await create.getByRole('button', { name: 'Створити поверх' }).click();
  await expect(levels).not.toHaveValue(initial);
  await expect(page.getByLabel('Поточний поверх')).toHaveText('Поверх 2');
  await page.keyboard.press('PageDown');
  await expect(levels).toHaveValue(initial);
  await page.keyboard.press('PageUp');
  await page.getByRole('button', { name: 'Налаштування поверху' }).click();
  const settings = page.getByRole('dialog', { name: 'Налаштування поверху' });
  await settings.getByLabel('Назва поверху').fill('Мансарда');
  await settings.getByLabel('Висота поверху, мм').fill('3000');
  await settings.getByRole('button', { name: 'Зберегти' }).click();
  await expect(page.getByLabel('Поточний поверх')).toHaveText('Мансарда');
  await page.getByRole('button', { name: 'Налаштування поверху' }).click();
  await settings.getByRole('button', { name: 'Видалити поверх' }).click();
  await settings.getByRole('button', { name: 'Видалити поверх і його вміст' }).click();
  await expect(levels).toHaveValue(initial);
  await expect(page.getByLabel('Поточний поверх')).not.toHaveText('Мансарда');
});
