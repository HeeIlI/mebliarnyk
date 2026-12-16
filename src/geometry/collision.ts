import type { Furniture, ProjectDocument } from '@/domain';
import { footprintAabb, pointBounds, rectsOverlap, wallBounds, type Bounds } from './bounds';
import { roomInnerPolygon } from './room';

/** Conservative for rotated items. Sweep along X to avoid comparing distant pairs. */
export function findCollisions(doc: ProjectDocument) {
  const boxes = [
    ...Object.values(doc.furniture).map((f) => ({ id: f.id, box: footprintAabb(f) })),
    ...Object.keys(doc.walls).map((id) => ({ id: null, box: wallBounds(doc, id) })),
  ];
  boxes.sort((a, b) => a.box.minX - b.box.minX);
  const result = new Set<string>();
  for (const [i, current] of boxes.entries()) {
    for (let j = i + 1; j < boxes.length; j++) {
      const other = boxes[j];
      if (!other || other.box.minX >= current.box.maxX) break;
      if (!rectsOverlap(current.box, other.box)) continue;
      if (current.id) result.add(current.id);
      if (other.id) result.add(other.id);
    }
  }
  return result;
}

function interiors(doc: ProjectDocument) {
  return Object.keys(doc.rooms).map((id) => pointBounds(roomInnerPolygon(doc, id)));
}
export function isFootprintInsideRoom(
  doc: ProjectDocument,
  f: Furniture,
  rooms: Bounds[] = interiors(doc),
) {
  const box = footprintAabb(f);
  return rooms.some(
    (r) => r.minX <= box.minX && r.minY <= box.minY && r.maxX >= box.maxX && r.maxY >= box.maxY,
  );
}

type Warnings = { collisions: Set<string>; outside: Set<string>; count: number };
let cached: { doc: ProjectDocument; rooms: Bounds[]; warnings: Warnings } | undefined;
export function selectWarnings(doc: ProjectDocument): Warnings {
  const sameRooms =
    cached &&
    cached.doc.rooms === doc.rooms &&
    cached.doc.walls === doc.walls &&
    cached.doc.nodes === doc.nodes;
  if (sameRooms && cached && cached.doc.furniture === doc.furniture) return cached.warnings;
  const rooms = sameRooms && cached ? cached.rooms : interiors(doc);
  const collisions = findCollisions(doc),
    outside = new Set<string>();
  for (const item of Object.values(doc.furniture)) {
    if (!isFootprintInsideRoom(doc, item, rooms)) outside.add(item.id);
  }
  const warnings = { collisions, outside, count: new Set([...outside, ...collisions]).size };
  cached = { doc, rooms, warnings };
  return warnings;
}
