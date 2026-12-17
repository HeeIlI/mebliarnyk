import { test, expect } from 'vitest';
import { createEmptyProject } from '@/domain';
import { replaceDocument, moveFurniture, undo, redo } from './index';
test('history / 200 items', async ({ bench }) => {
  const doc = createEmptyProject('Тест');
  for (let i = 0; i < 200; i++) {
    const id = String(i);
    doc.furniture[id] = {
      id,
      name: 'Стілець',
      levelId: Object.keys(doc.levels)[0] ?? '',
      mount: 'floor',
      elevationMm: 0,
      categoryId: 'chair',
      position: { x: i, y: 0 },
      rotationDeg: 0,
      widthMm: 400,
      depthMm: 400,
      heightMm: 750,
    };
  }
  expect(replaceDocument(doc).ok).toBe(true);
  expect(moveFurniture('199', { x: 5500, y: 2100 }).ok).toBe(true);
  const result = await bench('undo + redo', () => {
    undo();
    redo();
  }).run();
  expect(result.latency.mean).toBeLessThanOrEqual(16);
});
