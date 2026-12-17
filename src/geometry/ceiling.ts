import { isSimplePolygon, type Point, type ProjectDocument, type Wall } from '@/domain';
import { findFaces } from './faces';
import { roomInnerPolygon, wallAxis } from './room';

const ROUNDING_EPS_MM = 1e-7;
type Edge = [Point, Point];
const delta = (a: Point, b: Point): Point => ({ x: b.x - a.x, y: b.y - a.y });
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const at = (a: Point, b: Point, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const loopEdges = (points: readonly Point[]): Edge[] =>
  points.map((a, i) => [a, points[(i + 1) % points.length] ?? a]);
const key = (point: Point) =>
  Math.round(point.x / ROUNDING_EPS_MM) + ',' + Math.round(point.y / ROUNDING_EPS_MM);

function pointPosition(point: Point, boundary: readonly Edge[]) {
  let inside = false;
  for (const [a, b] of boundary) {
    const ab = delta(a, b);
    const p = delta(a, point);
    const along = dot(p, ab);
    if (
      Math.abs(cross(ab, p)) <= ROUNDING_EPS_MM * Math.hypot(ab.x, ab.y) &&
      along >= 0 &&
      along <= dot(ab, ab)
    )
      return 'edge';
    if (a.y > point.y !== b.y > point.y && point.x < a.x + ((point.y - a.y) * ab.x) / ab.y)
      inside = !inside;
  }
  return inside ? 'inside' : 'outside';
}

function splitAt(a: Point, b: Point, boundary: readonly Edge[]) {
  const d = delta(a, b);
  const cuts = [0, 1];
  for (const [c, e] of boundary) {
    const other = delta(c, e);
    const from = delta(a, c);
    const denominator = cross(d, other);
    if (denominator === 0) {
      if (cross(d, from) === 0)
        cuts.push(dot(from, d) / dot(d, d), dot(delta(a, e), d) / dot(d, d));
      continue;
    }
    const u = cross(from, d) / denominator;
    if (u >= 0 && u <= 1) cuts.push(cross(from, other) / denominator);
  }
  return [...new Set(cuts.filter((t) => t >= 0 && t <= 1))].sort((a, b) => a - b);
}

function boundaryFragments(source: Edge[], clip: Edge[]): Edge[] {
  return source.flatMap(([a, b]) => {
    const cuts = splitAt(a, b, clip);
    return cuts.slice(1).flatMap((t, i): Edge[] => {
      const start = cuts[i] ?? 0;
      if (pointPosition(at(a, b, (t + start) / 2), clip) === 'outside') return [];
      const edge: Edge = [at(a, b, start), at(a, b, t)];
      return key(edge[0]) === key(edge[1]) ? [] : [edge];
    });
  });
}

function oriented(points: readonly Point[]): Edge[] {
  const edges = loopEdges(points);
  return edges.reduce((sum, [a, b]) => sum + cross(a, b), 0) > 0
    ? edges
    : edges.map(([a, b]) => [b, a]);
}

function intersection(subject: readonly Point[], clip: readonly Point[]) {
  const a = oriented(subject);
  const b = oriented(clip);
  const links = new Map<string, Edge>();
  for (const edge of [...boundaryFragments(a, b), ...boundaryFragments(b, a)]) {
    const from = key(edge[0]);
    const to = key(edge[1]);
    // Opposite coincident edges bound zero area. Co-directed edges share an enclosed region.
    if (!links.delete(to + ':' + from)) links.set(from + ':' + to, edge);
  }
  const next = new Map<string, Point>();
  for (const [from, to] of links.values()) {
    if (next.has(key(from))) return [];
    next.set(key(from), to);
  }
  const start = links.values().next().value?.[0];
  if (!start) return [];
  const polygon: Point[] = [];
  let point: Point | undefined = start;
  while (point) {
    polygon.push(point);
    const previous = point;
    point = next.get(key(previous));
    next.delete(key(previous));
  }
  if (next.size || key(polygon[polygon.length - 1] ?? start) !== key(start)) return [];
  polygon.pop();
  return polygon;
}

export function clipZoneToRoom(
  doc: ProjectDocument,
  roomId: string,
  points: readonly Point[],
): Point[] {
  if (!Object.hasOwn(doc.rooms, roomId) || !isSimplePolygon(points)) return [];
  const boundary = roomInnerPolygon(doc, roomId);
  if (!isSimplePolygon(boundary)) return [];
  const edges = loopEdges(boundary);
  const result = intersection(points, boundary).flatMap((p) => {
    const nearest = [Math.floor(p.x), Math.ceil(p.x)]
      .flatMap((x) => [Math.floor(p.y), Math.ceil(p.y)].map((y) => ({ x, y })))
      .filter((candidate) => pointPosition(candidate, edges) !== 'outside')
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    return nearest ? [nearest] : [];
  });
  const clean = result.filter(
    (point, i) => key(point) !== key(result[(i + 1) % result.length] ?? point),
  );
  return isSimplePolygon(clean) &&
    loopEdges(clean).every(([a, b]) =>
      splitAt(a, b, edges)
        .slice(1)
        .every(
          (t, i, cuts) =>
            pointPosition(at(a, b, (t + (cuts[i - 1] ?? 0)) / 2), edges) !== 'outside',
        ),
    )
    ? clean
    : [];
}

export function ceilingZonePolygon(doc: ProjectDocument, zoneId: string): Point[] {
  return Object.hasOwn(doc.ceilingZones, zoneId) ? (doc.ceilingZones[zoneId]?.points ?? []) : [];
}

export function levelOutline(doc: ProjectDocument, levelId: string): Wall[] {
  const walls = Object.values(doc.walls).filter((wall) => wall.levelId === levelId);
  const nodes = Object.values(doc.nodes).filter((node) => node.levelId === levelId);
  const indices = new Map(nodes.map((node, i) => [node.id, i]));
  const edges = walls.flatMap(({ startNodeId, endNodeId }): [number, number][] => {
    const a = indices.get(startNodeId);
    const b = indices.get(endNodeId);
    return a === undefined || b === undefined ? [] : [[a, b]];
  });
  const faces = findFaces({ nodes: nodes.map((node) => node.position), edges });
  const polygons = faces.map((face) =>
    loopEdges(
      face.flatMap((id) => {
        const node = nodes[id];
        return node ? [node.position] : [];
      }),
    ),
  );
  return walls.filter((wall) => {
    if (wall.kind === 'separator') return false;
    const [a, b] = wallAxis(doc, wall.id);
    const middle = at(a, b, 0.5);
    const positions = polygons.map((polygon) => pointPosition(middle, polygon));
    return (
      !positions.includes('inside') &&
      positions.filter((position) => position === 'edge').length < 2
    );
  });
}
