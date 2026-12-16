import type { Point } from '@/domain';

function orientation(a: Point, b: Point, p: Point) {
  return Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
}

function intersects(a: Point, b: Point, c: Point, d: Point) {
  if (
    Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
    Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
    Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
    Math.max(c.y, d.y) < Math.min(a.y, b.y)
  )
    return false;
  return (
    orientation(a, b, c) * orientation(a, b, d) <= 0 &&
    orientation(c, d, a) * orientation(c, d, b) <= 0
  );
}

export function isSimplePolygon(points: readonly Point[]) {
  if (points.length < 3) return false;
  const edges = points.map((a, i) => ({ a, b: points[(i + 1) % points.length] ?? a }));
  for (const [i, { a, b }] of edges.entries()) {
    if ((a.x === b.x && a.y === b.y) || !Number.isFinite(a.x) || !Number.isFinite(a.y))
      return false;
    const next = edges[(i + 1) % edges.length]?.b;
    if (
      next &&
      !orientation(a, b, next) &&
      (a.x - b.x) * (next.x - b.x) + (a.y - b.y) * (next.y - b.y) > 0
    )
      return false;
    for (let j = i + 2; j < edges.length; j++) {
      if (i === 0 && j === edges.length - 1) continue;
      const other = edges[j];
      if (other && intersects(a, b, other.a, other.b)) return false;
    }
  }
  return true;
}

export function polygonAreaMm2(points: readonly Point[]) {
  if (!isSimplePolygon(points)) throw new RangeError('Expected a simple polygon');
  let area = 0;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length] ?? a;
    area += a.x * b.y - a.y * b.x;
  }
  return Math.abs(area) / 2;
}
