/// <reference lib="dom" />
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { evaluate, roomIoU } from './fixtures/recognitionMetrics';
import { referencePlan } from './fixtures/recognitionPlans';

test('checks room IoU for identical, partial and disjoint contours', () => {
  const room = { left: 0, right: 10, top: 0, bottom: 10 };
  const polygon = (x: number) => [
    { x, y: 0 },
    { x: x + 10, y: 0 },
    { x: x + 10, y: 10 },
    { x, y: 10 },
  ];
  expect(roomIoU(room, polygon(0))).toBe(1);
  expect(roomIoU(room, polygon(5))).toBeCloseTo(1 / 3);
  expect(roomIoU(room, polygon(10))).toBe(0);
});

test('measures Worker accuracy against 20 synthetic plans', async ({ page }, info) => {
  test.setTimeout(60000);
  await page.goto('/');
  await page.waitForFunction(() => typeof window.recognizeForTest === 'function');
  const scores: ReturnType<typeof evaluate>[] = [];
  for (let index = 0; index < 20; index++) {
    const fixture = referencePlan(index);
    const result = await page.evaluate(async ({ width, height, strokes, labels, mmPerPx }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('Canvas unavailable');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, width, height);
      for (const [x, y, w, h, color] of strokes) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
      }
      ctx.fillStyle = '#393939';
      ctx.font = '11px sans-serif';
      for (const { x, y, text } of labels) ctx.fillText(text, x, y);
      const bitmap = await createImageBitmap(canvas);
      try {
        const recognize = window.recognizeForTest;
        const calibrated = await recognize(bitmap, { mmPerPx });
        const estimated = await recognize(bitmap, {});
        return { calibrated, estimated, png: canvas.toDataURL('image/png').split(',')[1]! };
      } finally {
        bitmap.close();
      }
    }, fixture);
    scores.push(evaluate(fixture, result.calibrated, result.estimated));
    const { strokes: _strokes, labels: _labels, ...reference } = fixture;
    await writeFile(info.outputPath(fixture.id + '.png'), Buffer.from(result.png, 'base64'));
    await writeFile(info.outputPath(fixture.id + '.json'), JSON.stringify(reference, null, 2));
  }
  const totals = (field: 'walls' | 'openings') => {
    const total = scores.reduce(
      (sum, row) => ({
        tp: sum.tp + row[field].tp,
        expected: sum.expected + row[field].expected,
        predicted: sum.predicted + row[field].predicted,
      }),
      { tp: 0, expected: 0, predicted: 0 },
    );
    return {
      ...total,
      precision: total.tp / total.predicted,
      recall: total.tp / total.expected,
      f1: (2 * total.tp) / (total.expected + total.predicted),
    };
  };
  const overlaps = scores.flatMap((row) => row.rooms.matchedIoU);
  const rooms = {
    expected: scores.reduce((sum, row) => sum + row.rooms.expected, 0),
    predicted: scores.reduce((sum, row) => sum + row.rooms.predicted, 0),
    matched: overlaps.length,
    meanMatchedIoU: overlaps.reduce((sum, value) => sum + value, 0) / overlaps.length,
  };
  const summary = { walls: totals('walls'), openings: totals('openings'), rooms };
  await info.attach('recognition-metrics', {
    body: JSON.stringify({ summary, scores }, null, 2),
    contentType: 'application/json',
  });
  await writeFile(info.outputPath('metrics.json'), JSON.stringify({ summary, scores }, null, 2));
  expect(scores).toHaveLength(20);
  expect(rooms.expected).toBe(50);
  expect(scores.every((score) => score.calibratedErrorPct === 0)).toBe(true);
  // Baseline 1.00 for both metrics, recorded in docs/recognition-report.md.
  expect(summary.walls.f1).toBeGreaterThanOrEqual(0.98);
  expect(summary.openings.f1).toBeGreaterThanOrEqual(0.98);
  expect(rooms.matched / rooms.expected).toBeGreaterThanOrEqual(0.85);
});
