import { test, expect } from 'vitest';
import { createEmptyProject } from '@/domain';
import { snap } from './snapping';
test('snap with 300 walls and 200 items', async ({ bench }) => {
  const doc = createEmptyProject('A'),
    levelId = Object.keys(doc.levels)[0] ?? '';
  for (let i = 0; i <= 300; i++) {
    const id = String(i);
    doc.nodes[id] = { id, levelId, position: { x: i * 500, y: (i % 2) * 1000 } };
    if (i)
      doc.walls['w' + id] = {
        id: 'w' + id,
        levelId,
        startNodeId: String(i - 1),
        endNodeId: id,
        thicknessMm: 100,
        role: 'unknown',
        kind: 'wall',
      };
    if (i < 200)
      doc.furniture['f' + id] = {
        id: 'f' + id,
        levelId,
        name: 'Chair',
        position: { x: i * 500, y: 100 },
        widthMm: 400,
        depthMm: 400,
        heightMm: 700,
        rotationDeg: 0,
        mount: 'floor',
        elevationMm: 0,
        categoryId: 'chair',
      };
  }
  const result = await bench('snap', () => {
    snap({ point: { x: 2400, y: 500 }, scale: 0.1 }, { doc, levelId });
  }).run();
  expect(result.latency.mean).toBeLessThanOrEqual(1);
});
