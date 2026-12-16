import { mm2ToM2, newId, type Point, type ProjectDocument, type Room } from '@/domain';
import { polygonAreaMm2 } from './polygon';

export const DEFAULT_WALL_THICKNESS_MM = 100;
export const DEFAULT_WALL_HEIGHT_MM = 2700;
type RoomInput = Point & {
  widthMm: number;
  depthMm: number;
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
    nodes[id] = { id, position };
    return id;
  });
  nodeIds.forEach((startNodeId, i) => {
    const id = newId(),
      endNodeId = nodeIds[(i + 1) % nodeIds.length];
    if (endNodeId)
      walls[id] = { id, startNodeId, endNodeId, thicknessMm, heightMm, role: 'unknown' };
  });
  const room: Room = { id: newId(), name, nodeIds };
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

/** Independent rectangular rooms only. Inset each axis by its own half-thickness. */
export function roomInnerPolygon(doc: ProjectDocument, id: string): Point[] {
  const points = roomPolygon(doc, id);
  const keys = new Set(doc.rooms[id]?.nodeIds);
  const centre = points.reduce(
    (sum, p) => ({ x: sum.x + p.x / points.length, y: sum.y + p.y / points.length }),
    { x: 0, y: 0 },
  );
  const insets = new Map<number, number>(),
    depths = new Map<number, number>();
  for (const w of Object.values(doc.walls)) {
    if (!keys.has(w.startNodeId) || !keys.has(w.endNodeId)) continue;
    const [a, b] = wallAxis(doc, w.id);
    if (a.x === b.x) insets.set(a.x, w.thicknessMm / 2);
    else depths.set(a.y, w.thicknessMm / 2);
  }
  return points.map(({ x, y }) => ({
    x: x + Math.sign(centre.x - x) * (insets.get(x) ?? 0),
    y: y + Math.sign(centre.y - y) * (depths.get(y) ?? 0),
  }));
}

export function roomAreaM2(doc: ProjectDocument, id: string) {
  return mm2ToM2(polygonAreaMm2(roomInnerPolygon(doc, id)));
}
