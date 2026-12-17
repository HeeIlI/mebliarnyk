import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector2 } from 'three';
import { distanceMm, mmToMeters as m, type Point, type ProjectDocument } from '@/domain';
import { roomPolygon, type wallSolids } from '@/geometry';

export type Solid = ReturnType<typeof wallSolids>[number];
export function wallParts(s: Solid, height = s.topMm - s.bottomMm) {
  const length = distanceMm(...s.axis);
  const edges = [...new Set([0, length, ...s.openings.flatMap((o) => [o.fromMm, o.toMm])])].sort(
    (a, b) => a - b,
  );
  return edges.slice(1).flatMap((to, i) => {
    const from = edges[i] ?? 0;
    const gaps = s.openings
      .filter((o) => o.fromMm < to && o.toMm > from)
      .sort((a, b) => a.sillMm - b.sillMm);
    const result = [];
    let bottom = 0;
    for (const o of gaps) {
      const top = Math.min(height, o.sillMm);
      if (top > bottom) result.push({ from, to, bottom, top });
      bottom = Math.max(bottom, o.headMm);
    }
    if (bottom < height) result.push({ from, to, bottom, top: height });
    return result;
  });
}
export function wallBasis({ axis: [a, b] }: Solid) {
  const length = distanceMm(a, b);
  const x = (b.x - a.x) / length,
    z = (b.y - a.y) / length;
  return {
    length,
    x,
    z,
    yaw: -Math.atan2(z, x),
    origin: a,
    local: (p: Point) => ({
      x: (p.x - a.x) * x + (p.y - a.y) * z,
      y: (p.y - a.y) * x - (p.x - a.x) * z,
    }),
  };
}
function clip(points: Point[], edge: number, sign: number) {
  const result: Point[] = [];
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length] ?? a;
    if ((a.x - edge) * sign >= 0) result.push(a);
    if ((a.x - edge) * (b.x - edge) < 0)
      result.push({ x: edge, y: a.y + ((b.y - a.y) * (edge - a.x)) / (b.x - a.x) });
  }
  return result;
}
export function contour(points: Point[]) {
  return new Shape(points.map((p) => new Vector2(m(p.x), -m(p.y))));
}
// Wall-local +Z is the plan's positive normal. Preserve mitres at the first and last strips.
export function wallGeometry(s: Solid, height: number) {
  const { origin, length, x, z, local } = wallBasis(s);
  const points = s.footprint.map(local);
  const output = new BufferGeometry();
  const positions: number[][] = [[], [], []];
  const uv: number[][] = [[], [], []];
  for (const p of wallParts(s, height)) {
    let poly = points;
    if (p.from > 0) poly = clip(poly, p.from, 1);
    if (p.to < length) poly = clip(poly, p.to, -1);
    if (poly.length < 3) continue;
    const part = new ExtrudeGeometry(contour(poly), {
      depth: m(p.top - p.bottom),
      bevelEnabled: false,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, m(p.bottom), 0);
    const pos = part.getAttribute('position'),
      normal = part.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const n = normal.getZ(i);
      const side = n > 0.999 ? 0 : n < -0.999 ? 1 : 2;
      positions[side]?.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      uv[side]?.push(
        pos.getX(i) + m(origin.x * x + origin.y * z),
        Math.abs(normal.getY(i)) > 0.99 ? pos.getZ(i) : pos.getY(i),
      );
    }
    part.dispose();
  }
  let start = 0;
  positions.forEach((values, i) => {
    if (values.length) output.addGroup(start, values.length / 3, i);
    start += values.length / 3;
  });
  output.setAttribute('position', new Float32BufferAttribute(positions.flat(), 3));
  output.setAttribute('uv', new Float32BufferAttribute(uv.flat(), 2));
  output.computeVertexNormals();
  return output;
}
export function roomSides(doc: ProjectDocument) {
  const sides = new Map<string, string>();
  for (const room of Object.values(doc.rooms)) {
    const points = roomPolygon(doc, room.id);
    const area = points.reduce((sum, p, i) => {
      const q = points[(i + 1) % points.length] ?? p;
      return sum + p.x * q.y - q.x * p.y;
    }, 0);
    room.nodeIds.forEach((a, i) => {
      const b = room.nodeIds[(i + 1) % points.length];
      sides.set(JSON.stringify(area > 0 ? [a, b] : [b, a]), room.id);
    });
  }
  return sides;
}
