import { expect, it } from 'vitest';
import { ProjectDocument, Opening } from '@/domain';
import { wallSolids } from '@/geometry';
import demo from '../../../fixtures/v1/demo-room.json';
import { wallParts, wallGeometry } from './structure';
import { leaves } from './openings';
const doc = ProjectDocument.parse(demo);
const wall = wallSolids(doc, 'demo:L1')[0]!;
const gaps = [
  { id: 'a', fromMm: 400, toMm: 1200, sillMm: 0, headMm: 2100 },
  { id: 'b', fromMm: 1700, toMm: 2400, sillMm: 800, headMm: 2100 },
  { id: 'c', fromMm: 2800, toMm: 3200, sillMm: 0, headMm: 2000 },
];
it.each([
  [0, 1],
  [1, 3],
  [3, 8],
] as const)('conserves wall area with %i openings', (count, expected) => {
  const openings = gaps.slice(0, count);
  const parts = wallParts({ ...wall, openings });
  expect(parts).toHaveLength(expected);
  const area = parts.reduce((s, p) => s + (p.to - p.from) * (p.top - p.bottom), 0);
  expect(area).toBe(
    3600 * 2700 - openings.reduce((s, g) => s + (g.toMm - g.fromMm) * (g.headMm - g.sillMm), 0),
  );
  const geometry = wallGeometry({ ...wall, openings }, 2700);
  geometry.computeBoundingBox();
  expect(geometry.boundingBox?.max.y).toBeCloseTo(2.7);
  expect(new Set(geometry.groups.map((g) => g.materialIndex))).toEqual(new Set([0, 1, 2]));
  geometry.dispose();
});
it('drops the missing end jamb and clips only remaining material in low walls', () => {
  const solid = { ...wall, openings: [{ ...gaps[0]!, fromMm: 0 }] };
  expect(wallParts(solid)).toHaveLength(2);
  expect(wallParts(solid, 300)).toEqual([{ from: 1200, to: 3600, bottom: 0, top: 300 }]);
});
it('resolves local hinge and swing independently for all four door types', () => {
  for (const leaf of ['single', 'double', 'sliding', 'pocket'] as const)
    for (const hinge of ['start', 'end'] as const)
      for (const opensTo of ['pos', 'neg'] as const) {
        const door = Opening.parse({
          id: 'd',
          wallId: 'a',
          offsetMm: 0,
          widthMm: 900,
          heightMm: 2100,
          sillMm: 0,
          kind: 'door',
          door: { leaf, hinge, opensTo },
        });
        const parts = leaves(door, true);
        expect(parts).toHaveLength(leaf === 'double' ? 2 : 1);
        const first = parts[0]!;
        expect(Math.sign(first.hinge)).toBe(hinge === 'start' ? -1 : 1);
        if (leaf === 'single' || leaf === 'double')
          expect(Math.sign(-Math.sin(first.angle) * first.center)).toBe(opensTo === 'pos' ? 1 : -1);
        else expect(Math.sign(first.slide)).toBe(Math.sign(first.hinge));
      }
});
