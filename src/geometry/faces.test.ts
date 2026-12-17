import { expect, it } from 'vitest';
import { createEmptyProject } from '@/domain';
import { findFaces, intersectSegments, wallFootprints, splitAt } from './faces';
import { rectRoom } from './room';
it('walks only bounded faces through junctions and dangling branches', () => {
  const nodes = [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
    [2, 0],
    [2, 4],
    [1, 1],
  ].map(([x = 0, y = 0]) => ({ x, y }));
  const edges: [number, number][] = [
    [0, 4],
    [4, 1],
    [1, 2],
    [2, 5],
    [5, 3],
    [3, 0],
    [4, 5],
    [0, 6],
  ];
  expect(findFaces({ nodes, edges }).map((f) => f.length)).toEqual([4, 4]);
  expect(findFaces({ nodes, edges: edges.reverse() })).toHaveLength(2);
});
it('splits crossing diagonals and rejects zero axes', () => {
  const a = { x: 0, y: 0 },
    b = { x: 300, y: 400 };
  expect(splitAt(a, b, 250)).toEqual({ x: 150, y: 200 });
  expect(intersectSegments(a, b, { x: 300, y: 0 }, { x: 0, y: 400 })).toEqual({ x: 150, y: 200 });
  expect(intersectSegments(a, a, a, b)).toBeUndefined();
});
it('mitres corners independently of wall order', () => {
  const doc = createEmptyProject('A'),
    levelId = Object.keys(doc.levels)[0] ?? '';
  const { walls, nodes } = rectRoom({
    levelId,
    x: 0,
    y: 0,
    widthMm: 4000,
    depthMm: 3000,
    name: 'A',
  });
  Object.assign(doc, { walls, nodes });
  const result = wallFootprints(doc, levelId);
  expect(Object.values(result)[0]).toContainEqual({ x: -50, y: -50 });
  expect(
    wallFootprints({ ...doc, walls: Object.fromEntries(Object.entries(walls).reverse()) }, levelId),
  ).toEqual(result);
});
