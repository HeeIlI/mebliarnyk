import { chromium, expect, test } from '@playwright/test';

test('settings survive a browser restart in the same profile', async ({ baseURL }, info) => {
  const start = () =>
    chromium.launchPersistentContext(info.outputPath('profile'), {
      baseURL,
      colorScheme: 'light',
      viewport: { width: 1280, height: 720 },
    });
  for (const restart of [false, true]) {
    const context = await start();
    try {
      const page = await context.newPage();
      await page.goto('/');
      const open = page.getByRole('button', { name: 'Налаштування', exact: true });
      const dialog = page.getByRole('dialog', { name: 'Налаштування', exact: true });
      const width = dialog.getByLabel('Ширина інспектора, пкс');
      const theme = dialog.getByLabel('Тема');
      const units = dialog.getByLabel('Одиниці розмірів');
      await open.click();
      if (!restart) {
        await width.fill('330');
        await theme.selectOption('dark');
        await units.selectOption('mm');
        await dialog.getByRole('button', { name: 'Зберегти' }).click();
      } else {
        await expect(width).toHaveValue('330');
        await expect(theme).toHaveValue('dark');
        await expect(units).toHaveValue('mm');
        await width.fill('280');
        await theme.selectOption('light');
        await page.keyboard.press('Escape');
      }
      await expect(open).toBeFocused();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.getByLabel('Панелі проєкту')).toHaveCSS('width', '330px');
      if (restart) {
        const click = async (x: number) => {
          const p = await page.evaluate(
            (x) => window.__mebliarnyk.worldToScreen({ x, y: 1500 }),
            x,
          );
          await page.mouse.click(p.x, p.y);
        };
        await page.keyboard.press('w');
        await click(500);
        await click(3500);
        await page.keyboard.press('Enter');
        await page.keyboard.press('Escape');
        await click(1200);
        const length = page.getByLabel('Довжина, мм', { exact: true });
        await expect(length).toHaveValue('3000');
        await length.fill('3,1 м');
        await length.press('Enter');
        await expect(length).toHaveValue('3100');
        await open.click();
        await units.selectOption('m');
        await dialog.getByRole('button', { name: 'Зберегти' }).click();
        await expect(page.getByLabel('Довжина, м', { exact: true })).toHaveValue('3,1');
      }
    } finally {
      await context.close();
    }
  }
});
