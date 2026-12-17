import { fabric } from './resources';
import { mmToMeters as m, type Furniture, type ProjectDocument } from '@/domain';
import { roomPolygon, wallAxis } from '@/geometry';

export type Triple = [number, number, number];
export type WallBox = { id: string; position: Triple; size: Triple; yaw: number };
export type FurnitureBox = WallBox & { kind: keyof typeof fabric };
export type FloorShape = { id: string; points: [number, number][] };
type Model = { walls: WallBox[]; floors: FloorShape[]; furniture: FurnitureBox[] };

export function mapFurniture(f: Furniture): FurnitureBox {
  return {
    id: f.id,
    kind: Object.hasOwn(fabric, f.categoryId) ? (f.categoryId as keyof typeof fabric) : 'custom',
    position: [m(f.position.x), m(f.elevationMm) + m(f.heightMm) / 2, m(f.position.y)],
    size: [m(f.widthMm), m(f.heightMm), m(f.depthMm)],
    yaw: (-f.rotationDeg * Math.PI) / 180,
  };
}
export function mapWall(doc: ProjectDocument, id: string): WallBox {
  const w = doc.walls[id];
  if (!w) throw new RangeError('Missing wall');
  const height = w.heightMm ?? doc.levels[w.levelId]?.heightMm;
  if (!height) throw new RangeError('Missing height');
  const [a, b] = wallAxis(doc, id);
  const dx = b.x - a.x,
    dy = b.y - a.y;
  return {
    id,
    position: [m(a.x + b.x) / 2, m(height) / 2, m(a.y + b.y) / 2],
    size: [m(Math.hypot(dx, dy)), m(height), m(w.thicknessMm)],
    yaw: -Math.atan2(dy, dx),
  };
}
export function mapFloor(doc: ProjectDocument, id: string): FloorShape {
  return { id, points: roomPolygon(doc, id).map(({ x, y }) => [m(x), m(y)]) };
}

const models = new WeakMap<ProjectDocument, Model>();
/** For snapshots; live views reuse these same per-entity adapters without rebuilding siblings. */
export function buildSceneModel(doc: ProjectDocument): Model {
  const previous = models.get(doc);
  if (previous) return previous;
  const model = {
    walls: Object.keys(doc.walls).map((id) => mapWall(doc, id)),
    floors: Object.keys(doc.rooms).map((id) => mapFloor(doc, id)),
    furniture: Object.values(doc.furniture).map(mapFurniture),
  };
  models.set(doc, model);
  return model;
}
