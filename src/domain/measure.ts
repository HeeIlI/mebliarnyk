import type { Point } from './schema';

export const distanceMm = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const inRange = (x: number, a: number, b: number) => x >= Math.min(a, b) && x <= Math.max(a, b);

export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  const on = (p: Point, s: Point, e: Point) => inRange(p.x, s.x, e.x) && inRange(p.y, s.y, e.y);
  if (abC === 0 && on(c, a, b)) return true;
  if (abD === 0 && on(d, a, b)) return true;
  if (cdA === 0 && on(a, c, d)) return true;
  if (cdB === 0 && on(b, c, d)) return true;
  return abC * abD < 0 && cdA * cdB < 0;
}

export function isSimplePolygon(points: readonly Point[]): boolean {
  if (points.length < 3 || new Set(points.map(({ x, y }) => x + ',' + y)).size !== points.length)
    return false;
  return points.every((a, i) => {
    const b = points[(i + 1) % points.length];
    const c = points[(i + 2) % points.length];
    if (!b || !c) return false;
    // Adjacent edges may be collinear but must leave their common endpoint in opposite directions.
    if (cross(a, b, c) === 0 && (a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y) > 0)
      return false;
    const end = i === 0 ? points.length - 1 : points.length;
    return !points.slice(i + 2, end).some((other, offset) => {
      const next = points[(i + 3 + offset) % points.length];
      return next && segmentsIntersect(a, b, other, next);
    });
  });
}
