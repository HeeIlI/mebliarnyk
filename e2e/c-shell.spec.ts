import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`editor modes and tools stay accessible at ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const modes = page.getByRole('group', { name: 'Режим редагування' });
    for (const control of [
      modes,
      page.getByTestId('editor2d'),
      page.getByRole('group', { name: 'Вигляд' }),
      button('Каталог'),
      page.getByRole('status'),
    ]) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    const buildTools = { w: 'Стіна', d: 'Двері', n: 'Вікно', p: 'Проріз' };
    for (const [key, label] of Object.entries(buildTools)) {
      await page.keyboard.press(key);
      await expect(button(label)).toHaveAttribute('aria-pressed', 'true');
    }
    await page.keyboard.press('Escape');
    await expect(button('Вибір')).toHaveAttribute('aria-pressed', 'true');
    await button('Будівництво').focus();
    await page.keyboard.press('Tab');
    await expect(button('Облаштування')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button('Облаштування')).toHaveAttribute('aria-pressed', 'true');
    for (const key of Object.keys(buildTools)) {
      await page.keyboard.press(key);
      await expect(button('Вибір')).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(button('Стіна')).toHaveCount(0);
    await expect(button('Підкладка')).toHaveCount(0);
    await button('Каталог').click();
    await expect(button('Каталог')).toBeInViewport();
    await page.keyboard.press('3');
    await expect(button('Стеля')).toHaveAttribute('aria-pressed', 'true');
    await button('Короб').click();
    await expect(button('Короб')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('v');
    await expect(button('Вибір')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('1');
    await expect(button('Будівництво')).toHaveAttribute('aria-pressed', 'true');
  });
}

test('finds commands with fuzzy search, applies them and lists recent actions', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Гарячі клавіші' })).toBeVisible();
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Палітра команд' });
  await palette.getByRole('textbox', { name: 'Пошук команд' }).fill('стна');
  await palette.getByRole('textbox', { name: 'Пошук команд' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Стіна', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('Control+k');
  await expect(palette.getByRole('listitem').first()).toContainText('Стіна');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+Slash');
  await expect(page.getByRole('dialog', { name: 'Гарячі клавіші' })).toBeVisible();
});
