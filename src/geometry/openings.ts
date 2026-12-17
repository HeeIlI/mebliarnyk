import { segmentsIntersect, type Opening, type Point, type ProjectDocument } from '@/domain';
import { wallAxis } from './room';
import { wallFootprints } from './faces';
import { resolvedWallHeightMm, levelElevationMm } from './room';
import { MIN_OPENING_CORNER_GAP_MM } from './tolerances';
import { footprintAabb } from './bounds';

function basis(doc: ProjectDocument, id: string) {
  const [a, b] = wallAxis(doc, id),
    length = Math.hypot(b.x - a.x, b.y - a.y);
  const x = (b.x - a.x) / length,
    y = (b.y - a.y) / length;
  return {
    a,
    length,
    x,
    y,
    at: (u: number, v: number) => ({ x: a.x + x * u - y * v, y: a.y + y * u + x * v }),
  };
}
export function openingAt(doc: ProjectDocument, wallId: string, pointer: Point) {
  const { a, x, y } = basis(doc, wallId);
  return (pointer.x - a.x) * x + (pointer.y - a.y) * y;
}
type Placement = { offsetMm: number; reason?: 'openingFit' | 'openingOverlap' };
export function clampOpening(
  doc: ProjectDocument,
  input: Omit<Opening, 'id'>,
  ignoreId?: string,
): Placement {
  const { wallId, widthMm, offsetMm } = input,
    wall = doc.walls[wallId];
  if (
    !wall ||
    wall.kind === 'separator' ||
    input.sillMm + input.heightMm > resolvedWallHeightMm(doc, wallId)
  )
    return { offsetMm, reason: 'openingFit' };
  const { length, x, y } = basis(doc, wallId);
  function inset(node: string) {
    let half = 0;
    for (const other of Object.values(doc.walls)) {
      if (
        other.kind === 'separator' ||
        other.id === wallId ||
        (other.startNodeId !== node && other.endNodeId !== node)
      )
        continue;
      const dir = basis(doc, other.id);
      if (Math.abs(x * dir.y - y * dir.x) > 0.01) half = Math.max(half, other.thicknessMm / 2);
    }
    return Math.ceil(half) + MIN_OPENING_CORNER_GAP_MM;
  }
  const min = inset(wall.startNodeId),
    max = Math.floor(length) - widthMm - inset(wall.endNodeId);
  if (max < min) return { offsetMm, reason: 'openingFit' };
  const offset = Math.min(max, Math.max(min, Math.round(offsetMm)));
  for (const o of Object.values(doc.openings)) {
    if (
      o.id !== ignoreId &&
      o.wallId === wallId &&
      offset < o.offsetMm + o.widthMm &&
      offset + widthMm > o.offsetMm
    )
      return { offsetMm: offset, reason: 'openingOverlap' };
  }
  return { offsetMm: offset };
}
function swings(doc: ProjectDocument, o: Opening) {
  const door = o.door;
  if (!door || door.leaf === 'sliding' || door.leaf === 'pocket') return [];
  const { at } = basis(doc, o.wallId),
    radius = o.widthMm / (door.leaf === 'double' ? 2 : 1);
  return (door.leaf === 'double' ? ['start', 'end'] : [door.hinge]).map((hinge) => {
    const start = hinge === 'start',
      u = o.offsetMm + (start ? 0 : o.widthMm);
    const sign = door.opensTo === 'pos' ? 1 : -1;
    const face = (sign * (doc.walls[o.wallId]?.thicknessMm ?? 0)) / 2;
    return [
      at(u, face),
      ...Array.from({ length: 25 }, (_, i) => {
        const angle = (i * Math.PI) / 48;
        return at(
          u + (start ? 1 : -1) * radius * Math.cos(angle),
          face + sign * radius * Math.sin(angle),
        );
      }),
    ];
  });
}
export function doorSwing(doc: ProjectDocument, id: string) {
  const o = doc.openings[id];
  return o ? swings(doc, o).flat() : [];
}
function contains(poly: Point[], p: Point) {
  let inside = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length] ?? a;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  });
  return inside;
}
function overlap(a: Point[], b: Point[]) {
  return (
    a.some(
      (p, i) =>
        contains(b, p) ||
        b.some((q, j) =>
          segmentsIntersect(p, a[(i + 1) % a.length] ?? p, q, b[(j + 1) % b.length] ?? q),
        ),
    ) || b.some((q) => contains(a, q))
  );
}
export function openingWarnings(doc: ProjectDocument) {
  const warnings = new Set<string>();
  const arcs: { id: string; level: string; points: Point[] }[] = [];
  const items = Object.values(doc.furniture).map((f) => {
    const { minX, maxX, minY, maxY } = footprintAabb(f);
    return {
      f,
      points: [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
      ],
    };
  });
  for (const o of Object.values(doc.openings)) {
    const wall = doc.walls[o.wallId];
    if (!wall) continue;
    const regions = swings(doc, o);
    if (o.window) {
      const { at } = basis(doc, wall.id),
        d = wall.thicknessMm / 2 + 1;
      const u = o.offsetMm,
        v = u + o.widthMm;
      regions.push([at(u, -d), at(v, -d), at(v, d), at(u, d)]);
    }
    for (const points of regions) {
      for (const item of items) {
        const { f } = item;
        if (
          f.levelId === wall.levelId &&
          f.heightMm + f.elevationMm > o.sillMm &&
          f.elevationMm < o.sillMm + o.heightMm &&
          overlap(points, item.points)
        ) {
          warnings.add(o.id);
          warnings.add(f.id);
        }
      }
      if (!o.door) continue;
      for (const arc of arcs)
        if (arc.id !== o.id && arc.level === wall.levelId && overlap(points, arc.points)) {
          warnings.add(arc.id);
          warnings.add(o.id);
        }
      arcs.push({ id: o.id, level: wall.levelId, points });
    }
  }
  return warnings;
}
export function wallSolids(doc: ProjectDocument, levelId: string) {
  const footprints = wallFootprints(doc, levelId),
    bottomMm = levelElevationMm(doc, levelId);
  const byWall = new Map<string, Opening[]>();
  for (const o of Object.values(doc.openings)) {
    const list = byWall.get(o.wallId) ?? [];
    list.push(o);
    byWall.set(o.wallId, list);
  }
  return Object.entries(footprints).map(([wallId, footprint]) => ({
    wallId,
    footprint,
    bottomMm,
    topMm: bottomMm + resolvedWallHeightMm(doc, wallId),
    axis: wallAxis(doc, wallId),
    openings: (byWall.get(wallId) ?? [])
      .sort((a, b) => a.offsetMm - b.offsetMm)
      .map((o) => ({
        id: o.id,
        fromMm: o.offsetMm,
        toMm: o.offsetMm + o.widthMm,
        sillMm: o.sillMm,
        headMm: o.sillMm + o.heightMm,
      })),
  }));
}
