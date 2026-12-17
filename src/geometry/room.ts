import { insidePolygon, insetContour } from './faces';
import {
  isSimplePolygon,
  mm2ToM2,
  newId,
  type Point,
  type ProjectDocument,
  type Room,
} from '@/domain';
import { polygonAreaMm2 } from './polygon';

export const DEFAULT_WALL_THICKNESS_MM = 100;
export const DEFAULT_WALL_HEIGHT_MM = 2700;
type RoomInput = Point & {
  widthMm: number;
  depthMm: number;
  levelId?: string;
  name: string;
  thicknessMm?: number;
  heightMm?: number;
};

/** Node positions follow wall axes; clear width and depth each subtract one wall thickness. */
export function rectRoom({
  x,
  y,
  widthMm,
  depthMm,
  levelId = 'L1',
  name,
  thicknessMm = DEFAULT_WALL_THICKNESS_MM,
  heightMm = DEFAULT_WALL_HEIGHT_MM,
}: RoomInput) {
  if (
    ![x, y, widthMm, depthMm, thicknessMm, heightMm, x + widthMm, y + depthMm].every(
      Number.isSafeInteger,
    ) ||
    widthMm <= thicknessMm ||
    depthMm <= thicknessMm ||
    heightMm <= 0 ||
    thicknessMm <= 0
  )
    throw new RangeError('Invalid room dimensions');
  const nodes: ProjectDocument['nodes'] = {},
    walls: ProjectDocument['walls'] = {};
  const nodeIds = [
    { x, y },
    { x: x + widthMm, y },
    { x: x + widthMm, y: y + depthMm },
    { x, y: y + depthMm },
  ].map((position) => {
    const id = newId();
    nodes[id] = { id, levelId, position };
    return id;
  });
  nodeIds.forEach((startNodeId, i) => {
    const id = newId(),
      endNodeId = nodeIds[(i + 1) % nodeIds.length];
    if (endNodeId)
      walls[id] = {
        id,
        levelId,
        kind: 'wall',
        startNodeId,
        endNodeId,
        thicknessMm,
        heightMm,
        role: 'unknown',
      };
  });
  const room: Room = { id: newId(), levelId, name, nodeIds };
  return { nodes, walls, room };
}

export function wallAxis(doc: ProjectDocument, id: string): [Point, Point] {
  const wall = doc.walls[id];
  const a = wall && doc.nodes[wall.startNodeId],
    b = wall && doc.nodes[wall.endNodeId];
  if (!a || !b) throw new RangeError('Missing wall or node');
  return [a.position, b.position];
}

export function wallLengthMm(doc: ProjectDocument, id: string) {
  const [a, b] = wallAxis(doc, id);
  return Math.round(Math.hypot(b.x - a.x, b.y - a.y));
}

export function roomPolygon(doc: ProjectDocument, id: string) {
  const room = doc.rooms[id];
  if (!room) throw new RangeError('Missing room');
  return room.nodeIds.map((key) => {
    const node = doc.nodes[key];
    if (!node) throw new RangeError('Missing room node');
    return node.position;
  });
}

export function roomInnerPolygon(doc: ProjectDocument, id: string) {
  const points = roomPolygon(doc, id),
    ids = doc.rooms[id]?.nodeIds ?? [];
  const keys = new Set(ids);
  const widths = new Map<string, number>();
  const edge = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a]);
  for (const w of Object.values(doc.walls))
    if (keys.has(w.startNodeId) && keys.has(w.endNodeId))
      widths.set(edge(w.startNodeId, w.endNodeId), w.kind === 'separator' ? 0 : w.thicknessMm);
  return insetContour(
    points,
    ids.map((a, i) => widths.get(edge(a, ids[(i + 1) % ids.length] ?? a)) ?? 0),
  );
}
export const roomFloorPolygon = roomInnerPolygon;
export function roomAt(doc: ProjectDocument, levelId: string, point: Point) {
  return Object.values(doc.rooms).find(
    (r) => r.levelId === levelId && insidePolygon(roomInnerPolygon(doc, r.id), point),
  )?.id;
}
export function roomCeilingHeightMm(doc: ProjectDocument, id: string) {
  const r = doc.rooms[id];
  if (!r) throw RangeError('Missing room');
  return r.ceilingHeightMm ?? doc.levels[r.levelId]?.heightMm ?? DEFAULT_WALL_HEIGHT_MM;
}
export function resolvedWallHeightMm(doc: ProjectDocument, id: string) {
  const w = doc.walls[id];
  if (!w) throw RangeError('Missing wall');
  return w.heightMm ?? doc.levels[w.levelId]?.heightMm ?? DEFAULT_WALL_HEIGHT_MM;
}
export function levelElevationMm(doc: ProjectDocument, id: string) {
  const level = doc.levels[id];
  if (!level) throw RangeError('Missing level');
  return level.elevationMm;
}
export function roomAreaM2(doc: ProjectDocument, id: string) {
  return mm2ToM2(roomAreaMm2(doc, id));
}
export function roomAreaMm2(doc: ProjectDocument, id: string) {
  const points = roomInnerPolygon(doc, id);
  return isSimplePolygon(points) ? polygonAreaMm2(points) : 0;
}
