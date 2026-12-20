import { test, expect } from '@playwright/test';

test('keeps three independent designs and restores the active tab after reload', async ({
  page,
}) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const title = page.getByLabel('Назва проєкту', { exact: true });
  const rename = async (name: string) => {
    await title.fill(name);
    await title.press('Enter');
    await expect(title).toHaveValue(name);
  };
  const tabs = page.getByRole('tab');
  await rename('Квартира');
  await button('Нова вкладка').click();
  await expect(tabs).toHaveCount(2);
  await rename('Дача');
  await button('Нова вкладка').click();
  await expect(tabs).toHaveCount(3);
  await rename('Кухня');
  await tabs.nth(1).click();
  await button('Скасувати дію').click();
  await expect(title).toHaveValue('Новий проєкт');
  await tabs.first().click();
  await expect(title).toHaveValue('Квартира');
  await tabs.nth(1).click();
  await button('Повторити дію').click();
  await expect(title).toHaveValue('Дача');
  await expect(page.getByRole('status')).toHaveText('Збережено');
  await page.reload();
  await expect(tabs).toHaveText(['Квартира', 'Дача', 'Кухня']);
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(title).toHaveValue('Дача');
  await tabs.first().click({ button: 'middle' });
  await expect(tabs).toHaveCount(2);
});
test('duplicates, renames, closes and reopens a saved variant', async ({ page }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tabs = page.getByRole('tab');
  await tabs.first().click({ button: 'right' });
  await button('Дублювати як варіант').click();
  await expect(tabs).toHaveCount(2);
  await tabs.last().dblclick();
  await page.getByLabel('Назва варіанта').fill('З кабінетом');
  await button('Застосувати').click();
  await expect(tabs.last()).toContainText('З кабінетом');
  await tabs.last().click({ button: 'middle' });
  await expect(tabs).toHaveCount(1);
  await button('Відкрити проєкт').click();
  await page.getByLabel('Пошук проєктів').fill('кабінет');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /З кабінетом/ })
    .first()
    .click();
  await expect(tabs).toHaveCount(2);
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
});
