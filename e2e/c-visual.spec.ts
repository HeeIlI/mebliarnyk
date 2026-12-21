/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import products from '../public/catalog/catalog.json' with { type: 'json' };

const sampleIds = new Set(['00263850', '30449908', '30263844']);

test.use({ deviceScaleFactor: 1, reducedMotion: 'reduce' });
for (const width of [1280, 1920]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`editor with wall inspector and catalog at ${width} in ${colorScheme}`, async ({
      page,
    }, info) => {
      info.snapshotSuffix = '';
      await page.setViewportSize({ width, height: (width * 9) / 16 });
      await page.emulateMedia({ colorScheme });
      // The screenshot uses a fixed set of sample cards as the retail catalog grows.
      await page.route('**/catalog/catalog.json', (route) =>
        route.fulfill({ json: products.filter((product) => sampleIds.has(product.id)) }),
      );
      await page.goto('/');
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      await button('Відкрити приклад').click();
      await button('Імпортувати').click();
      await expect(page.getByLabel('Активний поверх').locator('option')).toHaveCount(2);
      await expect(page.getByRole('status')).toContainText('Збережено');
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      await page.addStyleTag({ content: '.status .version{visibility:hidden}' });
      const point = await page.evaluate(() => window.__mebliarnyk.worldToScreen({ x: 5000, y: 0 }));
      await page.mouse.click(point.x, point.y);
      await expect(
        page.getByRole('region', { name: 'Властивості' }).getByLabel('Довжина, см'),
      ).toBeVisible();
      const shot = async (name: string) => {
        await page.mouse.move(1, 1);
        // At 1280 px the editor snapshots exceed the shared tolerance because text metrics
        // differ between Windows and Linux. Keep both baselines at the same tolerance.
        const platform = process.platform === 'linux' && width === 1280 ? '-linux' : '';
        await expect(page).toHaveScreenshot(`${name}-${width}-${colorScheme}${platform}.png`, {
          maxDiffPixelRatio: 0.01,
          animations: 'disabled',
        });
      };
      await shot('wall');
      await button('Каталог').click();
      await expect(page.locator('.catalog article')).toHaveCount(3);
      await shot('catalog');
    });
  }
}
