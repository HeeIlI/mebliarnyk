import {
  isSimplePolygon,
  newId,
  MAX_ROOM_NODES,
  MAX_ROOMS,
  segmentsIntersect,
  type Point,
  type ProjectDocument,
  type Room,
} from '@/domain';
import { findFaces, roomAreaM2, roomPolygon } from '@/geometry';
import { execute, fail, type CommandOptions, type CommandResult } from '../../store';

type Recipe = (draft: ProjectDocument) => CommandResult;
export function runStructure(label: string, recipe: Recipe, opts?: CommandOptions): CommandResult {
  const outcome = { value: fail('invalid') };
  execute(
    label,
    (draft) => {
      outcome.value = recipe(draft);
    },
    opts,
  );
  return outcome.value;
}

export function copyStructure(doc: ProjectDocument): ProjectDocument {
  return {
    ...doc,
    nodes: { ...doc.nodes },
    walls: { ...doc.walls },
    rooms: { ...doc.rooms },
    openings: { ...doc.openings },
    ceilingZones: { ...doc.ceilingZones },
  };
}

function copyEntries<T>(target: Record<string, T>, next: Record<string, T>) {
  for (const id of Object.keys(target)) {
    if (!Object.hasOwn(next, id)) delete target[id];
  }
  for (const [id, value] of Object.entries(next)) {
    if (target[id] !== value) target[id] = value;
  }
}

export function publishStructure(draft: ProjectDocument, next: ProjectDocument) {
  copyEntries(draft.nodes, next.nodes);
  copyEntries(draft.walls, next.walls);
  copyEntries(draft.rooms, next.rooms);
  copyEntries(draft.openings, next.openings);
  copyEntries(draft.ceilingZones, next.ceilingZones);
}

export const edgeKey = (a: string, b: string) =>
  a < b ? JSON.stringify([a, b]) : JSON.stringify([b, a]);
export const contourKey = (nodeIds: readonly string[]) => JSON.stringify([...nodeIds].sort());

export function contourEdges(nodeIds: readonly string[]) {
  return new Set(nodeIds.map((a, i) => edgeKey(a, nodeIds[(i + 1) % nodeIds.length] ?? a)));
}

export function removeRoom(doc: ProjectDocument, id: string) {
  delete doc.rooms[id];
  for (const zone of Object.values(doc.ceilingZones)) {
    if (zone.roomId === id) delete doc.ceilingZones[zone.id];
  }
}

const signedSide = (a: Point, b: Point, p: Point) =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

function onSegment(p: Point, a: Point, b: Point) {
  return (
    signedSide(a, b, p) === 0 &&
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.y >= Math.min(a.y, b.y) &&
    p.y <= Math.max(a.y, b.y)
  );
}

function location(p: Point, polygon: readonly Point[]) {
  let inside = false;
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length] ?? a;
    if (onSegment(p, a, b)) return 'edge';
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y))
      inside = !inside;
  }
  return inside ? 'inside' : 'outside';
}

export function polygonsOverlap(a: readonly Point[], b: readonly Point[]) {
  const probes = (points: readonly Point[]) =>
    points.flatMap((p, i) => {
      const q = points[(i + 1) % points.length] ?? p;
      return [p, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }];
    });
  const aAgainstB = probes(a).map((p) => location(p, b));
  if (aAgainstB.some((side) => side === 'inside') || aAgainstB.every((side) => side === 'edge'))
    return true;
  if (probes(b).some((p) => location(p, a) === 'inside')) return true;
  return a.some((p, i) => {
    const q = a[(i + 1) % a.length] ?? p;
    return b.some((r, j) => {
      const s = b[(j + 1) % b.length] ?? r;
      return (
        segmentsIntersect(p, q, r, s) &&
        signedSide(p, q, r) * signedSide(p, q, s) < 0 &&
        signedSide(r, s, p) * signedSide(r, s, q) < 0
      );
    });
  });
}

const MIN_FACE_AREA_M2 = 0.5;
export function detectOn(
  doc: ProjectDocument,
  levelId: string,
  replaceDivided = false,
): CommandResult {
  const rooms = Object.values(doc.rooms).filter((room) => room.levelId === levelId);
  const known = new Set(rooms.map((room) => contourKey(room.nodeIds)));
  const faces = findFaces(doc, levelId);
  const boundaries = new Set(faces.map(contourKey));
  if (replaceDivided) {
    for (const room of rooms) {
      if (!boundaries.has(contourKey(room.nodeIds))) removeRoom(doc, room.id);
    }
  }
  const occupied = Object.values(doc.rooms)
    .filter((room) => room.levelId === levelId)
    .map((room) => roomPolygon(doc, room.id));
  let count = Object.keys(doc.rooms).length;
  let id = levelId;
  for (const nodeIds of faces) {
    if (known.has(contourKey(nodeIds))) continue;
    const points = nodeIds.flatMap((nodeId) => doc.nodes[nodeId]?.position ?? []);
    if (!isSimplePolygon(points) || occupied.some((polygon) => polygonsOverlap(points, polygon)))
      continue;
    if (nodeIds.length > MAX_ROOM_NODES) return fail('limit');
    const room: Room = { id: newId(), levelId, name: 'Кімната ' + (count + 1), nodeIds };
    doc.rooms[room.id] = room;
    if (roomAreaM2(doc, room.id) < MIN_FACE_AREA_M2) {
      delete doc.rooms[room.id];
      continue;
    }
    if (count >= MAX_ROOMS) return fail('limit');
    count++;
    id = room.id;
    occupied.push(points);
  }
  return { ok: true, id };
}
