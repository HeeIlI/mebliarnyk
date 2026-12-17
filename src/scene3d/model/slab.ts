import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import { mmToMeters, type Point } from '@/domain';

export function slabGeometry(rooms: Point[][], slabMm: number) {
  const depth = mmToMeters(slabMm);
  const positions: number[] = [];
  const edges = new Map<string, [Vector2, Vector2]>();
  const pointKey = (p: Vector2) => `${p.x},${p.y}`;
  const vertex = (p: Vector2, z: number) => positions.push(p.x, p.y, z);

  // Tessellate the caps by room and extrude only the boundary of their union.
  for (const room of rooms) {
    const points = room.map((p) => new Vector2(mmToMeters(p.x), -mmToMeters(p.y)));
    if (ShapeUtils.isClockWise(points)) points.reverse();
    for (const indices of ShapeUtils.triangulateShape(points, [])) {
      const [a, b, c] = indices.map((i) => points[i]);
      if (!a || !b || !c) continue;
      vertex(a, depth);
      vertex(b, depth);
      vertex(c, depth);
      vertex(c, 0);
      vertex(b, 0);
      vertex(a, 0);
    }
    for (const [i, a] of points.entries()) {
      const b = points[(i + 1) % points.length] ?? a;
      if (!edges.delete(`${pointKey(b)}:${pointKey(a)}`)) {
        edges.set(`${pointKey(a)}:${pointKey(b)}`, [a, b]);
      }
    }
  }
  for (const [a, b] of edges.values()) {
    vertex(a, 0);
    vertex(b, 0);
    vertex(a, depth);
    vertex(b, 0);
    vertex(b, depth);
    vertex(a, depth);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
