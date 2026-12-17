import { test, expect } from 'vitest';
import { createEmptyProject } from '@/domain';
import { wallFootprints } from './faces';
test('wall footprints / 300 walls', async ({ bench }) => {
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
  }
  const result = await bench('footprints', () => {
    wallFootprints(doc, levelId);
  }).run();
  expect(result.latency.mean).toBeLessThanOrEqual(2);
});
