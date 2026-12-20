/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import document from '../fixtures/v0/demo-room.json' with { type: 'json' };

test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
});

for (const [preset, name] of [
  ['Згори', 'demo-room-top.png'],
  ['Перспектива', 'demo-room-perspective.png'],
] as const) {
  test(`render the demo room: ${preset}`, async ({ page }, testInfo) => {
    // The screenshot contains only the scene rendered by software Chromium.
    testInfo.snapshotSuffix = '';
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const button = (label: string) => page.getByRole('button', { name: label, exact: true });

    await page.goto('/');
    // Keep the 3D reference framing independent of the editor rail and inspector width.
    await page.addStyleTag({ content: '.workspace { width: 853px; height: 795px; }' });
    await expect(page.getByTestId('editor2d').locator('canvas').first()).toBeVisible();
    await page.getByLabel('Файл проєкту').setInputFiles({
      name: 'demo-room.mebliarnyk.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          format: 'mebliarnyk',
          schemaVersion: document.schemaVersion,
          exportedAt: document.updatedAt,
          document,
        }),
      ),
    });
    await button('Імпортувати').click();
    await expect(page.getByLabel('Назва проєкту')).toHaveValue(document.name);

    await button('3D').click();
    const canvas = page.getByTestId('scene3d').locator('canvas');
    const frame = () => page.evaluate(() => window.__sceneStats?.().frame ?? 0);
    await expect(canvas).toBeVisible();
    await expect.poll(frame, { timeout: 15000 }).toBeGreaterThan(0);
    await page.waitForFunction(() => window.__sceneReview?.inspect().ready);
    const before = await frame();
    await button(preset).click();
    await expect(button(preset)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(frame, { timeout: 15000 }).toBeGreaterThan(before);

    // Hide the overlapping camera controls so platform fonts cannot affect the baseline.
    await page.addStyleTag({ content: '.scene-presets { visibility: hidden; }' });
    await expect(canvas).toHaveScreenshot(name, { maxDiffPixelRatio: 0.02 });
    expect(errors).toEqual([]);
  });
}
