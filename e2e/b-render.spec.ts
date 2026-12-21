/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import apartment from '../fixtures/v1/apartment-2-levels.json' with { type: 'json' };
declare global {
  interface Window {
    __sceneReview?: {
      render: (options: {
        width: number;
        height: number;
        quality: 'draft' | 'high';
        preset?: 'day' | 'evening';
        signal?: AbortSignal;
        onProgress?: (fraction: number) => void;
      }) => Promise<Blob>;
      view: (mode: 'inside' | 'all' | 'ghost-below') => void;
      project: (point: [number, number, number]) => { x: number; y: number };
      inspect: () => {
        ready: boolean;
        hinges: number[];
        doorAngles: number[];
        shadowMaps: number;
        ceilings: number;
        levels: number;
        ghosts: number;
        ghostShadows: number;
        selection: string[];
      };
    };
  }
}
test.use({
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
});
test('renders the apartment offscreen with a cancellable PNG export', async ({ page }, info) => {
  info.snapshotSuffix = '';
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('/');
  // Keep the 3D reference framing independent of the editor rail and inspector width.
  await page.addStyleTag({ content: '.workspace { width: 853px; height: 795px; }' });
  await page.locator('input[accept*="json"]').setInputFiles({
    name: 'apartment.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'mebliarnyk',
        schemaVersion: 1,
        exportedAt: apartment.updatedAt,
        document: apartment,
      }),
    ),
  });
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('Імпортувати');
  await expect(page.getByLabel('Назва проєкту')).toHaveValue(apartment.name);
  await click('3D');
  await page.waitForFunction(
    () => window.__sceneReview?.inspect().ready && window.__sceneStats?.().frame,
  );
  const canvas = page.getByTestId('scene3d').locator('canvas');
  await page.addStyleTag({ content: '.scene-presets { visibility: hidden; }' });
  await expect(canvas).toHaveScreenshot('apartment.png', { maxDiffPixelRatio: 0.02 });
  const result = await canvas.evaluate(async (el) => {
    const api = window.__sceneReview;
    if (!api) throw Error('Missing test API');
    const before = [el.getAttribute('width'), el.getAttribute('height')];
    const start = performance.now();
    const png = await api.render({ width: 1920, height: 1080, quality: 'high' });
    const bitmap = await createImageBitmap(png);
    const elapsed = performance.now() - start;
    const preview = new OffscreenCanvas(480, 270);
    const ctx = preview.getContext('2d');
    if (!ctx) throw Error('Offscreen preview unavailable');
    ctx.drawImage(bitmap, 0, 0, 480, 270);

    const pixels = ctx.getImageData(0, 0, 480, 270).data;
    const contrast = new Set(pixels.filter((_, i) => i % 4 === 0)).size;
    const bytes = await (await preview.convertToBlob()).arrayBuffer();
    const previewPng = Array.from(new Uint8Array(bytes));
    const controller = new AbortController();
    const progress: number[] = [];
    const cancelled = await api
      .render({
        width: 128,
        height: 128,
        quality: 'high',
        signal: controller.signal,
        onProgress(fraction) {
          progress.push(fraction);
          controller.abort();
        },
      })
      .then(
        () => false,
        (e: unknown) => e instanceof DOMException && e.name === 'AbortError',
      );
    return {
      before,
      after: [el.getAttribute('width'), el.getAttribute('height')],
      width: bitmap.width,
      height: bitmap.height,
      type: png.type,
      elapsed,
      cancelled,
      progress,
      contrast,
      previewPng,
      stats: api.inspect(),
    };
  });
  await info.attach('Apartment PNG preview', {
    body: Buffer.from(result.previewPng),
    contentType: 'image/png',
  });
  expect(result.contrast).toBeGreaterThan(100);
  expect(Buffer.from(result.previewPng)).toMatchSnapshot('apartment-high.png', {
    maxDiffPixelRatio: 0.02,
  });
  expect(result.after).toEqual(result.before);
  expect(result.stats.hinges.length).toBeGreaterThan(0);
  expect(result).toMatchObject({ width: 1920, height: 1080, type: 'image/png', cancelled: true });
  expect(result.elapsed).toBeLessThan(20000);
  expect(result.progress).toEqual([1 / 9]);
  const evening = await page.evaluate(async () => {
    const api = window.__sceneReview;
    if (!api) throw Error('Missing test API');
    const png = await api.render({ width: 640, height: 360, quality: 'high', preset: 'evening' });
    return Array.from(new Uint8Array(await png.arrayBuffer()));
  });
  expect(Buffer.from(evening)).toMatchSnapshot('apartment-evening.png', {
    maxDiffPixelRatio: 0.02,
  });
  const wall = await page.evaluate(() => window.__sceneReview?.project([4.5, 1.65, 0.075]));
  if (!wall) throw Error('Missing projection');
  await page.mouse.click(wall.x, wall.y);
  await expect
    .poll(() => page.evaluate(() => window.__sceneReview?.inspect().selection))
    .toEqual(['apartment:L1-w0']);
  await page.evaluate(() => window.__sceneReview?.view('all'));
  await expect.poll(() => page.evaluate(() => window.__sceneReview?.inspect().levels)).toBe(2);
  await page.evaluate(() => window.__sceneReview?.view('inside'));
  await expect.poll(() => page.evaluate(() => window.__sceneReview?.inspect().ceilings)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__sceneReview?.inspect().levels)).toBe(1);
  await page.evaluate(() =>
    document.querySelector<HTMLButtonElement>('.scene-presets button')?.click(),
  );
  await expect.poll(() => page.evaluate(() => window.__sceneReview?.inspect().ceilings)).toBe(0);
  await page.evaluate(() => window.__sceneReview?.view('ghost-below'));
  await expect
    .poll(() => page.evaluate(() => window.__sceneReview?.inspect().ghosts))
    .toBeGreaterThan(3);
  expect(await page.evaluate(() => window.__sceneReview?.inspect().ghostShadows)).toBe(0);
  expect(errors).toEqual([]);
});

test('flips a door from the plan and moves its rendered hinge', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  const click = async (x: number, y: number) => {
    const p = await page.evaluate((point) => window.__mebliarnyk.worldToScreen(point), { x, y });
    await page.mouse.click(p.x, p.y);
  };
  await page.keyboard.press('KeyW');
  await click(0, 0);
  await click(4000, 0);
  await click(4000, 3000);
  await click(0, 3000);
  await click(0, 0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyD');
  await click(2000, 0);
  await page.keyboard.press('Escape');
  await click(2000, 0);
  await page.getByRole('button', { name: '2D + 3D', exact: true }).click();
  const hinge = () => page.evaluate(() => window.__sceneReview?.inspect().hinges[0]);
  await expect.poll(hinge).toBeLessThan(0);
  await page.keyboard.press('KeyF');
  await expect.poll(hinge).toBeGreaterThan(0);
});
