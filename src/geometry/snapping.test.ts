import { it, expect } from 'vitest';
import { createEmptyProject, type Furniture } from '@/domain';
import { snap, alignTargets, equalSpacing, wallFaceSnap } from './snapping';
it('locks to the wall before grid, bypasses on Alt and rotates against its face', () => {
  const doc = createEmptyProject('A'),
    levelId = Object.keys(doc.levels)[0] ?? '';
  doc.nodes.a = { id: 'a', levelId, position: { x: 11, y: 20 } };
  doc.nodes.b = { id: 'b', levelId, position: { x: 4011, y: 20 } };
  doc.walls.w = {
    id: 'w',
    levelId,
    startNodeId: 'a',
    endNodeId: 'b',
    kind: 'wall',
    thicknessMm: 100,
    role: 'unknown',
  };
  const q = { point: { x: 16, y: 24 }, scale: 1 };
  expect(snap(q, { doc, levelId }).point).toEqual({ x: 11, y: 20 });
  expect(snap({ ...q, alt: true }, { doc, levelId }).point).toEqual(q.point);
  const f: Furniture = {
    id: 'a1',
    name: 'A',
    levelId,
    mount: 'floor',
    categoryId: 'chair',
    position: { x: 500, y: 275 },
    rotationDeg: 10,
    widthMm: 400,
    depthMm: 400,
    heightMm: 700,
    elevationMm: 0,
  };
  expect(wallFaceSnap(doc, f, 8)).toMatchObject({ position: { x: 500, y: 270 }, rotationDeg: 0 });
  for (const [i, x] of [500, 950, 2000].entries())
    doc.furniture[String(i)] = { ...f, id: String(i), rotationDeg: 0, position: { x, y: 275 } };
  expect(equalSpacing(doc, ['0', '1', '2'], 'x')['1']?.x).toBe(1250);
  expect(alignTargets(doc, ['0', '1', '2'], 'left')['2']?.x).toBe(500);
});
