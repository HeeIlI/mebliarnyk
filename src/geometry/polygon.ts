import { isSimplePolygon, type Point } from '@/domain';
export { isSimplePolygon };
export function polygonAreaMm2(points: readonly Point[]) {
  if (!isSimplePolygon(points)) throw new RangeError('Expected a simple polygon');
  let area = 0;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length] ?? a;
    area += a.x * b.y - a.y * b.x;
  }
  return Math.abs(area) / 2;
}
