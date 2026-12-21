/// <reference lib="dom" />
import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    recognizeForTest(
      this: void,
      image: ImageBitmap,
      options: {
        mmPerPx?: number;
        signal?: AbortSignal;
        onProgress: (stage: string, ratio: number) => void;
      },
    ): Promise<{
      mmPerPx: number;
      rooms: unknown[];
      walls: unknown[];
      openings: { kind: string; widthMm: number }[];
    }>;
  }
}

test('recognizes synthetic plans off-thread, reports progress and cancels a running job', async ({
  page,
}, info) => {
  const workers: string[] = [];
  page.on('worker', (w) => workers.push(w.url()));
  await page.goto('/');
  await page.waitForFunction(() => typeof window.recognizeForTest === 'function', undefined, {
    timeout: 4000,
  });
  const result = await page.evaluate(async () => {
    const recognize = window.recognizeForTest;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2000;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Canvas unavailable');
    ctx.fillStyle = '#252525';
    const timings = [];
    const controller = new AbortController();
    ctx.fillRect(12, 12, 488, 8);
    const source = await createImageBitmap(canvas);
    const aborted: number[] = [];
    const cancellation = await recognize(source, {
      signal: controller.signal,
      onProgress: (_, ratio) => {
        aborted.push(ratio);
        if (ratio > 0) controller.abort();
      },
    }).then(
      () => 'resolved',
      (error: DOMException) => error.name,
    );
    source.close();
    for (const count of [1, 2, 3, 4]) {
      ctx.clearRect(0, 0, 2000, 2000);
      for (const y of [12, 492]) ctx.fillRect(12, y, 480 * count + 8, 8);
      for (let i = 0; i <= count; i++) ctx.fillRect(13 + i * 480, 16, 6, 480);
      ctx.clearRect(56, 12, 50, 8);
      for (const y of [14, 18]) ctx.fillRect(56, y, 50, 1);
      const bitmap = await createImageBitmap(canvas);
      const progress: number[] = [];
      const start = performance.now();
      const plan = await recognize(bitmap, {
        mmPerPx: 20,
        onProgress: (_, ratio) => progress.push(ratio),
      });
      timings.push({
        count,
        ms: performance.now() - start,
        progress,
        rooms: plan.rooms.length,
        walls: plan.walls.length,
        opening: plan.openings[0]?.kind,
      });
      bitmap.close();
    }
    return { cancellation, aborted, timings };
  });
  await info.attach('worker-results', {
    body: JSON.stringify(result),
    contentType: 'application/json',
  });
  expect(workers.filter((url) => url.includes('/recognition-'))).toHaveLength(5);
  expect(result.cancellation).toBe('AbortError');
  expect(result.aborted.at(-1)).toBeGreaterThan(0);
  expect(result.aborted).not.toContain(1);
  for (const row of result.timings) {
    expect(row.rooms).toBe(row.count);
    expect(row.walls).toBe(row.count + 3);
    expect(row.opening).toBe('window');
    expect(row.progress[0]).toBe(0);
    expect(row.progress.at(-1)).toBe(1);
    expect(row.progress.length).toBeGreaterThan(3);
    expect(row.progress).toEqual([...new Set(row.progress)].sort((a, b) => a - b));
    expect(row.ms).toBeLessThanOrEqual(5000);
  }
});

test('keeps the original calibration when reducing a large bitmap', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => typeof window.recognizeForTest === 'function');
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 4096;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Missing canvas');
    ctx.scale(2, 2);
    ctx.fillRect(12, 12, 488, 8);
    ctx.clearRect(56, 12, 50, 8);
    for (const y of [14, 18]) ctx.fillRect(56, y, 50, 1);
    const bitmap = await createImageBitmap(canvas);
    const proposal = await window.recognizeForTest(bitmap, {
      mmPerPx: 10,
      onProgress: () => undefined,
    });
    const width = bitmap.width;
    bitmap.close();
    return { width, scale: proposal.mmPerPx, opening: proposal.openings[0] };
  });
  expect(result).toMatchObject({
    width: 4096,
    scale: 10,
    opening: { kind: 'window', widthMm: 1000 },
  });
});
