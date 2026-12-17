import { segmentsIntersect, type Furniture, type Point, type ProjectDocument } from '@/domain';
import { footprintAabb, pointBounds, rectsOverlap, wallBounds } from './bounds';
import { roomInnerPolygon, wallAxis } from './room';
import { insidePolygon, intersectSegments } from './faces';
import { openingWarnings } from './openings';
import { TOUCH_TOLERANCE_MM } from './tolerances';

function corners(f: Furniture) {
  const r = (f.rotationDeg * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u = 0, v = 0]) => {
    const x = (u * f.widthMm) / 2,
      y = (v * f.depthMm) / 2;
    return { x: f.position.x + x * c - y * s, y: f.position.y + x * s + y * c };
  });
}
function hitsWall(doc: ProjectDocument, id: string, points: Point[]) {
  const [a, b] = wallAxis(doc, id),
    dx = b.x - a.x,
    dy = b.y - a.y,
    length = Math.hypot(dx, dy);
  const thickness = doc.walls[id]?.thicknessMm ?? 0;
  const offsets = points.map((p) => ((p.y - a.y) * dx - (p.x - a.x) * dy) / length);
  return (
    Math.max(...offsets) > -thickness / 2 + TOUCH_TOLERANCE_MM &&
    Math.min(...offsets) < thickness / 2 - TOUCH_TOLERANCE_MM
  );
}
export function findCollisions(doc: ProjectDocument) {
  const boxes = [
    ...Object.values(doc.furniture).map((f) => ({
      id: f.id,
      level: f.levelId,
      box: footprintAabb(f),
      item: f,
    })),
    ...Object.values(doc.walls)
      .filter((w) => w.kind === 'wall')
      .map((w) => ({ id: w.id, level: w.levelId, box: wallBounds(doc, w.id), item: null })),
  ];
  boxes.sort((a, b) => a.box.minX - b.box.minX);
  const result = new Set<string>();
  for (const [i, current] of boxes.entries()) {
    for (let j = i + 1; j < boxes.length; j++) {
      const other = boxes[j];
      if (!other || other.box.minX >= current.box.maxX) break;
      if (current.level !== other.level || !rectsOverlap(current.box, other.box)) continue;
      const a = current.item,
        b = other.item;
      if (a && b) {
        if (
          a.elevationMm + a.heightMm <= b.elevationMm ||
          b.elevationMm + b.heightMm <= a.elevationMm
        )
          continue;
        result.add(a.id);
        result.add(b.id);
      } else if (a || b) {
        const item = a ?? b;
        if (item && hitsWall(doc, a ? other.id : current.id, corners(item))) result.add(item.id);
      }
    }
  }
  return result;
}
function interiors(doc: ProjectDocument) {
  return Object.values(doc.rooms).map((room) => {
    const points = roomInnerPolygon(doc, room.id);
    return { points, level: room.levelId, box: pointBounds(points), id: room.id };
  });
}
export function isFootprintInsideRoom(doc: ProjectDocument, f: Furniture, rooms = interiors(doc)) {
  const box = footprintAabb(f),
    foot = corners(f);
  return rooms.some(
    ({ level, points, box: r }) =>
      level === f.levelId &&
      r.minX <= box.minX &&
      r.minY <= box.minY &&
      r.maxX >= box.maxX &&
      r.maxY >= box.maxY &&
      foot.every((p) => insidePolygon(points, p)) &&
      !points.some((p, i) => {
        const q = points[(i + 1) % points.length] ?? p;
        return foot.some((a, j) => {
          const b = foot[(j + 1) % foot.length] ?? a;
          const hit = intersectSegments(p, q, a, b);
          return (
            hit &&
            ![p, q, a, b].some((v) => Math.hypot(v.x - hit.x, v.y - hit.y) <= TOUCH_TOLERANCE_MM)
          );
        });
      }),
  );
}
type Interiors = ReturnType<typeof interiors>;
function structuralWarnings(doc: ProjectDocument, rooms: Interiors) {
  const ids = new Set<string>();
  for (const zone of Object.values(doc.ceilingZones)) {
    const room = rooms.find((r) => r.id === zone.roomId);
    if (room && zone.points.some((p) => !insidePolygon(room.points, p))) ids.add(zone.id);
  }
  for (const [i, r] of rooms.entries())
    for (let j = i + 1; j < rooms.length; j++) {
      const other = rooms[j];
      if (!other || r.level !== other.level || !rectsOverlap(r.box, other.box)) continue;
      if (
        r.points.some((p) => insidePolygon(other.points, p)) ||
        other.points.some((p) => insidePolygon(r.points, p))
      ) {
        ids.add(r.id);
        ids.add(other.id);
      }
    }
  const lines = Object.values(doc.walls)
    .map((w) => ({ w, axis: wallAxis(doc, w.id), box: pointBounds(wallAxis(doc, w.id)) }))
    .sort((a, b) => a.box.minX - b.box.minX);
  for (const [i, a] of lines.entries())
    for (let j = i + 1; j < lines.length; j++) {
      const b = lines[j];
      if (!b || b.box.minX > a.box.maxX) break;
      if (a.w.levelId !== b.w.levelId || a.box.maxY < b.box.minY || b.box.maxY < a.box.minY)
        continue;
      if (
        [a.w.startNodeId, a.w.endNodeId].some(
          (id) => id === b.w.startNodeId || id === b.w.endNodeId,
        )
      )
        continue;
      if (segmentsIntersect(...a.axis, ...b.axis)) {
        ids.add(a.w.id);
        ids.add(b.w.id);
      }
    }
  return ids;
}
type Warnings = {
  collisions: Set<string>;
  outside: Set<string>;
  openings: Set<string>;
  structure: Set<string>;
  count: number;
};
let cached: { doc: ProjectDocument; rooms: Interiors; warnings: Warnings } | undefined;
export function selectWarnings(doc: ProjectDocument): Warnings {
  const same =
    cached &&
    cached.doc.rooms === doc.rooms &&
    cached.doc.walls === doc.walls &&
    cached.doc.nodes === doc.nodes &&
    cached.doc.ceilingZones === doc.ceilingZones;
  if (
    same &&
    cached &&
    cached.doc.furniture === doc.furniture &&
    cached.doc.openings === doc.openings
  )
    return cached.warnings;
  const rooms = same && cached ? cached.rooms : interiors(doc);
  const structure = same && cached ? cached.warnings.structure : structuralWarnings(doc, rooms);
  const collisions = findCollisions(doc),
    outside = new Set<string>(),
    openings = openingWarnings(doc);
  for (const f of Object.values(doc.furniture)) {
    if (!isFootprintInsideRoom(doc, f, rooms)) outside.add(f.id);
    if (openings.has(f.id)) collisions.add(f.id);
  }
  const warnings = {
    collisions,
    outside,
    openings,
    structure,
    count: new Set([...outside, ...collisions, ...openings, ...structure]).size,
  };
  cached = { doc, rooms, warnings };
  return warnings;
}
