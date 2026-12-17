import { expect, it } from 'vitest';
import { distanceMm, isSimplePolygon, segmentsIntersect } from './measure';

const p = (x: number, y: number) => ({ x, y });

it('measures a diagonal without rounding', () => {
  expect(distanceMm(p(0, 0), p(1, 1))).toBe(Math.SQRT2);
});

it('detects crossings, endpoint touches and collinear overlap', () => {
  const a = p(0, 0);
  const b = p(4, 0);
  expect(segmentsIntersect(a, b, p(2, -2), p(2, 2))).toBe(true);
  expect(segmentsIntersect(a, b, b, p(4, 2))).toBe(true);
  expect(segmentsIntersect(a, b, p(2, 0), p(7, 0))).toBe(true);
  expect(segmentsIntersect(a, b, p(5, 0), p(7, 0))).toBe(false);
  expect(segmentsIntersect(a, b, p(0, 1), p(4, 1))).toBe(false);
});

it('accepts concave polygons and vertices inserted along a straight edge', () => {
  expect(isSimplePolygon([p(0, 0), p(2, 0), p(4, 0), p(4, 4), p(2, 2), p(0, 4)])).toBe(true);
});

it('rejects crossings, repeated vertices, collinear loops and adjacent backtracking', () => {
  const a = p(0, 0);
  const b = p(4, 0);
  const c = p(4, 4);
  const d = p(0, 4);
  expect(isSimplePolygon([a, c, b, d])).toBe(false);
  expect(isSimplePolygon([a, b, c, d, b])).toBe(false);
  expect(isSimplePolygon([a, b, p(2, 0)])).toBe(false);
  expect(isSimplePolygon([a, b, p(2, 0), d])).toBe(false);
  expect(isSimplePolygon([a, a, b, c])).toBe(false);
});
