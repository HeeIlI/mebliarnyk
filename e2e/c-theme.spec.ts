/// <reference lib="dom" />
import { test, expect } from '@playwright/test';
for (const theme of ['light', 'dark'] as const) {
  test('offline typography and icons in ' + theme + ' mode', async ({ page }, info) => {
    info.snapshotSuffix = '';
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto('/');
    const logo = page.getByRole('heading', { level: 1 });
    await expect(logo).toHaveText('меблярник.');
    expect(
      await page.evaluate(
        async () => (await document.fonts.load('550 13px Inter', 'Єє Її Ґґ Іі')).length,
      ),
    ).toBeGreaterThan(0);
    const icon = page.getByRole('button', { name: 'Гарячі клавіші' }).locator('svg');
    await expect
      .poll(() => icon.evaluate((e) => (e as SVGSVGElement).getBBox().width))
      .toBeGreaterThan(0);
    await expect(icon).toHaveScreenshot('keys-' + theme + '.png', { maxDiffPixelRatio: 0.02 });
    const surface = await logo.evaluate(
      (e) => getComputedStyle(e.closest('header')!).backgroundColor,
    );
    expect(surface).toBe(theme === 'light' ? 'rgb(255, 254, 250)' : 'rgb(41, 42, 39)');
  });
}
