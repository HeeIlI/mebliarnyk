import { expect, test } from '@playwright/test';

test('chooses a starting action and loads a fresh copy of the two-level example', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Новий проєкт').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Створити', exact: true }).click();
  await expect(button('Завантажити план з картинки')).toBeVisible();
  await button('Намалювати стіни').click();
  await expect(button('Стіна')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await button('Відкрити приклад').click();
  await page
    .getByRole('dialog', { name: 'Імпорт проєкту' })
    .getByRole('button', { name: 'Імпортувати' })
    .click();
  await expect(page.getByLabel('Активний поверх').locator('option')).toHaveCount(2);
  await expect(button('Відкрити приклад')).toHaveCount(0);
});
