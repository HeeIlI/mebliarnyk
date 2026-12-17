import { distanceMm, type Point, type ProjectDocument } from '@/domain';
import { MITER_LIMIT, PARALLEL_EPSILON } from './tolerances';

type Graph = { nodes: Point[]; edges: [number, number][] };
const delta = (a: Point, b: Point) => ({ x: b.x - a.x, y: b.y - a.y });
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const along = (a: Point, d: Point, t: number) => ({ x: a.x + t * d.x, y: a.y + t * d.y });
export function splitAt(a: Point, b: Point, atMm: number) {
  const length = distanceMm(a, b);
  if (!length || atMm < 0 || atMm > length) throw RangeError('Outside wall');
  return along(a, delta(a, b), atMm / length);
}
export function intersectSegments(a: Point, b: Point, c: Point, d: Point) {
  const u = delta(a, b),
    v = delta(c, d),
    r = delta(a, c),
    det = cross(u, v);
  if (Math.abs(det) < PARALLEL_EPSILON) return;
  const t = cross(r, v) / det,
    s = cross(r, u) / det;
  if (t >= 0 && t <= 1 && s >= 0 && s <= 1) return along(a, u, t);
}
function cycles({ nodes, edges }: Graph) {
  const outgoing = nodes.map(() => new Set<number>());
  for (const [a, b] of edges) {
    if (a === b || !nodes[a] || !nodes[b]) continue;
    outgoing[a]?.add(b);
    outgoing[b]?.add(a);
  }
  // Peel pendant trees before walking the half-edges of bounded faces.
  const leaves = outgoing.flatMap((set, id) => (set.size === 1 ? [id] : []));
  for (const id of leaves) {
    const neighbors = outgoing[id];
    if (!neighbors) continue;
    for (const other of neighbors) {
      const adjacent = outgoing[other];
      adjacent?.delete(id);
      if (adjacent?.size === 1) leaves.push(other);
    }
    neighbors.clear();
  }
  const rings = outgoing.map((neighbors, i) => {
    const p = nodes[i];
    const angle = (id: number) => {
      const q = nodes[id];
      return q && p ? Math.atan2(q.y - p.y, q.x - p.x) : 0;
    };
    return [...neighbors].sort((a, b) => angle(a) - angle(b));
  });
  const seen = new Set<number>(),
    faces: number[][] = [];
  for (const [start, ring] of rings.entries())
    for (const first of ring) {
      let a = start,
        b = first;
      const path: number[] = [];
      const index = new Map<number, number>();
      while (!seen.has(a * nodes.length + b)) {
        seen.add(a * nodes.length + b);
        const prev = index.get(a);
        if (prev !== undefined) {
          for (const removed of path.splice(prev)) index.delete(removed);
        }
        index.set(a, path.length);
        path.push(a);
        const around = rings[b];
        if (!around?.length) break;
        const next = around[(around.indexOf(a) + around.length - 1) % around.length];
        if (next === undefined) break;
        a = b;
        b = next;
      }
      if (path.length < 3 || a !== start || b !== first) continue;
      const area = path.reduce((sum, id, i) => {
        const p = nodes[id],
          q = nodes[path[(i + 1) % path.length] ?? id];
        return p && q ? sum + cross(p, q) : sum;
      }, 0);
      if (area > 0) faces.push(path);
    }
  return faces;
}
export function findFaces(graph: Graph): number[][];
export function findFaces(doc: ProjectDocument, levelId: string): string[][];
export function findFaces(input: Graph | ProjectDocument, levelId?: string) {
  if ('edges' in input) return cycles(input);
  const nodes = Object.values(input.nodes).filter((n) => n.levelId === levelId);
  const indices = new Map(nodes.map((n, i) => [n.id, i]));
  const edges: [number, number][] = [];
  for (const wall of Object.values(input.walls)) {
    const a = indices.get(wall.startNodeId),
      b = indices.get(wall.endNodeId);
    if (a !== undefined && b !== undefined) edges.push([a, b]);
  }
  return cycles({ nodes: nodes.map((n) => n.position), edges }).map((face) =>
    face.map((i) => nodes[i]?.id ?? ''),
  );
}
type Ray = {
  center?: Point;
  id: string;
  dir: Point;
  half: number;
  angle: number;
  left: Point;
  right: Point;
};
function ray(id: string, p: Point, q: Point, half: number): Ray {
  const dir = along({ x: 0, y: 0 }, delta(p, q), 1 / distanceMm(p, q));
  const normal = { x: -dir.y, y: dir.x };
  return {
    id,
    dir,
    half,
    angle: Math.atan2(dir.y, dir.x),
    left: along(p, normal, -half),
    right: along(p, normal, half),
  };
}
function join(p: Point, a: Ray, b: Ray) {
  const det = cross(a.dir, b.dir);
  if (Math.abs(det) < PARALLEL_EPSILON) return;
  const intersection = along(a.right, a.dir, cross(delta(a.right, b.left), b.dir) / det);
  if (distanceMm(p, intersection) <= MITER_LIMIT * Math.max(a.half, b.half)) {
    a.right = intersection;
    b.left = intersection;
  }
}
export function wallFootprints(doc: ProjectDocument, levelId: string): Record<string, Point[]> {
  const joints = new Map<string, Ray[]>(),
    pairs: [Ray, Ray][] = [];
  function register(id: string, r: Ray) {
    const list = joints.get(id) ?? [];
    list.push(r);
    joints.set(id, list);
    return r;
  }
  for (const w of Object.values(doc.walls)) {
    if (w.levelId !== levelId || w.kind === 'separator') continue;
    const a = doc.nodes[w.startNodeId]?.position,
      b = doc.nodes[w.endNodeId]?.position;
    if (!a || !b || !distanceMm(a, b)) continue;
    pairs.push([
      register(w.startNodeId, ray(w.id, a, b, w.thicknessMm / 2)),
      register(w.endNodeId, ray(w.id, b, a, w.thicknessMm / 2)),
    ]);
  }
  for (const [id, rays] of joints) {
    const p = doc.nodes[id]?.position;
    if (!p || rays.length < 2) continue;
    if (rays.length > 2) for (const r of rays) r.center = p;
    rays.sort((a, b) => a.angle - b.angle || a.id.localeCompare(b.id));
    rays.forEach((a, i) => join(p, a, rays[(i + 1) % rays.length] ?? a));
  }
  return Object.fromEntries(
    pairs.map(([a, b]) => [
      a.id,
      [
        a.left,
        b.right,
        ...(b.center ? [b.center] : []),
        b.left,
        a.right,
        ...(a.center ? [a.center] : []),
      ],
    ]),
  );
}
export function insetContour(points: Point[], widths: number[]) {
  const winding = Math.sign(
    points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length] ?? p), 0),
  );
  return points.map((p, i) => {
    const prev = (i + points.length - 1) % points.length,
      next = (i + 1) % points.length;
    const a = ray('', p, points[prev] ?? p, (widths[prev] ?? 0) / 2),
      b = ray('', p, points[next] ?? p, (widths[i] ?? 0) / 2);
    const first = winding > 0 ? b : a,
      second = winding > 0 ? a : b;
    join(p, first, second);
    return first.right;
  });
}
export function insidePolygon(poly: Point[], p: Point) {
  let inside = false;
  for (const [i, a] of poly.entries()) {
    const b = poly[(i + 1) % poly.length] ?? a;
    const d = cross(delta(a, b), delta(a, p));
    if (
      Math.abs(d) < PARALLEL_EPSILON &&
      p.x >= Math.min(a.x, b.x) &&
      p.x <= Math.max(a.x, b.x) &&
      p.y >= Math.min(a.y, b.y) &&
      p.y <= Math.max(a.y, b.y)
    )
      return true;
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y))
      inside = !inside;
  }
  return inside;
}
