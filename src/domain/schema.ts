import * as z from 'zod';
import { EntityId, newId } from './ids';
import { distanceMm, isSimplePolygon } from './measure';
import {
  MAX_CEILING_ZONES,
  MAX_COORDINATE_MM,
  MAX_FURNITURE_SIZE_MM,
  MAX_FURNITURE,
  MAX_LEVELS,
  MAX_LINE_MINOR,
  MAX_NODES,
  MAX_OPENINGS,
  MAX_ROOM_NODES,
  MAX_ROOMS,
  MAX_UNDERLAYS,
  MAX_WALLS,
  MAX_ZONE_NODES,
  SUPPORTED_SCHEMA_VERSION,
} from './limits';

export const Name = z.string().trim().min(1).max(80);
export const Slug = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export type Slug = z.infer<typeof Slug>;
export const Mm = z.number().int().min(-MAX_COORDINATE_MM).max(MAX_COORDINATE_MM);
export type Mm = z.infer<typeof Mm>;
export const PositiveMm = z.number().int().positive();
export type PositiveMm = z.infer<typeof PositiveMm>;
const nonnegativeInt = z.number().int().nonnegative();
const rotation = z.number().min(0).lt(360);
export const Point = z.strictObject({ x: Mm, y: Mm });
export type Point = z.infer<typeof Point>;

export const Level = z.strictObject({
  id: EntityId,
  name: Name,
  order: nonnegativeInt,
  elevationMm: Mm,
  heightMm: PositiveMm,
  slabMm: PositiveMm,
});
export type Level = z.infer<typeof Level>;
export const WallNode = z.strictObject({ id: EntityId, levelId: EntityId, position: Point });
export type WallNode = z.infer<typeof WallNode>;
export const Wall = z.strictObject({
  id: EntityId,
  levelId: EntityId,
  startNodeId: EntityId,
  endNodeId: EntityId,
  kind: z.enum(['wall', 'separator']),
  thicknessMm: PositiveMm,
  heightMm: PositiveMm.optional(),
  role: z.enum(['unknown', 'user-marked-bearing', 'user-marked-partition']),
  finishPos: Slug.optional(),
  finishNeg: Slug.optional(),
});
export type Wall = z.infer<typeof Wall>;
export const Room = z.strictObject({
  id: EntityId,
  levelId: EntityId,
  name: Name,
  nodeIds: z.array(EntityId).min(3).max(MAX_ROOM_NODES),
  type: z
    .enum([
      'living',
      'bedroom',
      'kitchen',
      'bathroom',
      'toilet',
      'hall',
      'corridor',
      'balcony',
      'storage',
      'office',
      'kids',
      'other',
    ])
    .optional(),
  floorMaterialId: Slug.optional(),
  wallMaterialId: Slug.optional(),
  ceilingHeightMm: PositiveMm.optional(),
  ceilingMaterialId: Slug.optional(),
});
export type Room = z.infer<typeof Room>;
export const Opening = z
  .strictObject({
    id: EntityId,
    wallId: EntityId,
    kind: z.enum(['door', 'window', 'passage']),
    offsetMm: nonnegativeInt,
    widthMm: PositiveMm,
    heightMm: PositiveMm,
    sillMm: nonnegativeInt,
    door: z
      .strictObject({
        leaf: z.enum(['single', 'double', 'sliding', 'pocket']),
        hinge: z.enum(['start', 'end']),
        opensTo: z.enum(['pos', 'neg']),
      })
      .optional(),
    window: z
      .strictObject({
        type: z.enum(['fixed', 'casement', 'tilt-turn', 'sliding', 'balcony']),
        sections: z.number().int().min(1).max(6),
      })
      .optional(),
    modelId: Slug.optional(),
    frameMaterialId: Slug.optional(),
  })
  .refine((opening) => (opening.door !== undefined) === (opening.kind === 'door'), {
    path: ['door'],
  })
  .refine((opening) => (opening.window !== undefined) === (opening.kind === 'window'), {
    path: ['window'],
  })
  .refine((opening) => opening.kind === 'window' || opening.sillMm === 0, { path: ['sillMm'] });
export type Opening = z.infer<typeof Opening>;

export const ProductSnapshot = z
  .strictObject({
    productId: EntityId.optional(),
    name: Name,
    retailer: z.string().trim().min(1).max(160).optional(),
    sourceUrl: z
      .url({ protocol: /^https?$/ })
      .max(2048)
      .optional(),
    unitPriceMinor: z.number().int().nonnegative().optional(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    observedAt: z.iso.datetime().optional(),
    quantity: z.number().int().positive(),
  })
  .refine((p) => p.unitPriceMinor === undefined || p.currency !== undefined, { path: ['currency'] })
  .refine(
    (p) => p.unitPriceMinor === undefined || p.unitPriceMinor * p.quantity <= MAX_LINE_MINOR,
    { path: ['unitPriceMinor'] },
  );
export type ProductSnapshot = z.infer<typeof ProductSnapshot>;

const size = PositiveMm.max(MAX_FURNITURE_SIZE_MM);
function boundedRecord<K extends z.ZodString, V extends z.ZodType>(
  key: K,
  value: V,
  limit: number,
) {
  // Bound the record before Zod allocates nested objects and diagnostics.
  return z
    .unknown()
    .refine(
      (input) => {
        if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
        const keys = Object.keys(input);
        return keys.length <= limit && !keys.includes('__proto__');
      },
      { message: 'Неприпустима колекція або перевищено ліміт ' + limit },
    )
    .pipe(z.record(key, value));
}

export const Furniture = z.strictObject({
  id: EntityId,
  levelId: EntityId,
  categoryId: Slug,
  name: Name,
  position: Point,
  rotationDeg: rotation,
  elevationMm: nonnegativeInt,
  mount: z.enum(['floor', 'wall', 'ceiling']),
  widthMm: size,
  depthMm: size,
  heightMm: size,
  modelId: Slug.optional(),
  params: boundedRecord(Slug, z.union([z.number(), z.boolean(), Slug]), 24).optional(),
  materials: boundedRecord(Slug, Slug, 12).optional(),
  mirrored: z.boolean().optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
  product: ProductSnapshot.optional(),
});
export type Furniture = z.infer<typeof Furniture>;

export const CeilingZone = z.strictObject({
  id: EntityId,
  roomId: EntityId,
  points: z.array(Point).min(3).max(MAX_ZONE_NODES),
  dropMm: z.number().int().min(1).max(1500),
  materialId: Slug.optional(),
  lightStrip: z.boolean(),
});
export type CeilingZone = z.infer<typeof CeilingZone>;
export const Underlay = z.strictObject({
  id: EntityId,
  levelId: EntityId,
  blobId: EntityId,
  name: Name,
  mime: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  widthPx: PositiveMm,
  heightPx: PositiveMm,
  mmPerPx: z.number().positive(),
  origin: Point,
  rotationDeg: rotation,
  opacity: z.number().min(0.05).max(1),
  visible: z.boolean(),
  locked: z.boolean(),
});
export type Underlay = z.infer<typeof Underlay>;

const documentShape = z.strictObject({
  schemaVersion: z.literal(SUPPORTED_SCHEMA_VERSION),
  id: EntityId,
  name: Name,
  unit: z.literal('mm'),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  familyId: EntityId,
  variantName: Name.optional(),
  levels: boundedRecord(EntityId, Level, MAX_LEVELS),
  nodes: boundedRecord(EntityId, WallNode, MAX_NODES),
  walls: boundedRecord(EntityId, Wall, MAX_WALLS),
  rooms: boundedRecord(EntityId, Room, MAX_ROOMS),
  openings: boundedRecord(EntityId, Opening, MAX_OPENINGS),
  furniture: boundedRecord(EntityId, Furniture, MAX_FURNITURE),
  ceilingZones: boundedRecord(EntityId, CeilingZone, MAX_CEILING_ZONES),
  underlays: boundedRecord(EntityId, Underlay, MAX_UNDERLAYS),
});
export type ProjectDocument = z.infer<typeof documentShape>;

const edgeKey = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a]);

export const ProjectDocument = documentShape.superRefine((doc, ctx) => {
  const reject = (...path: (string | number)[]) =>
    ctx.addIssue({ code: 'custom', path, message: 'Порушено цілісність проєкту' });
  const ids = new Set<string>();
  const tables = [
    'levels',
    'nodes',
    'walls',
    'rooms',
    'openings',
    'furniture',
    'ceilingZones',
    'underlays',
  ] as const;
  for (const table of tables) {
    const entities: Record<string, { id: string; levelId?: string }> = doc[table];
    for (const [key, entity] of Object.entries(entities)) {
      if (entity.id !== key || ids.has(entity.id)) reject(table, key, 'id');
      ids.add(entity.id);
      if (entity.levelId !== undefined && !Object.hasOwn(doc.levels, entity.levelId))
        reject(table, key, 'levelId');
    }
  }

  const orders = new Set<number>();
  for (const [key, level] of Object.entries(doc.levels)) {
    if (orders.has(level.order)) reject('levels', key, 'order');
    orders.add(level.order);
  }
  if (orders.size === 0) reject('levels');

  const edges = new Set<string>();
  const wallLengths = new Map<string, number>();
  for (const [key, wall] of Object.entries(doc.walls)) {
    const { startNodeId, endNodeId, levelId } = wall;
    const a = Object.hasOwn(doc.nodes, startNodeId) ? doc.nodes[startNodeId] : undefined;
    const b = Object.hasOwn(doc.nodes, endNodeId) ? doc.nodes[endNodeId] : undefined;
    if (a?.levelId !== levelId) reject('walls', key, 'startNodeId');
    if (b?.levelId !== levelId) reject('walls', key, 'endNodeId');
    if (!a || !b) continue;
    const length = distanceMm(a.position, b.position);
    const edge = edgeKey(startNodeId, endNodeId);
    if (length === 0 || edges.has(edge)) reject('walls', key, 'endNodeId');
    edges.add(edge);
    wallLengths.set(key, length);
  }

  for (const [key, room] of Object.entries(doc.rooms)) {
    const points = room.nodeIds.flatMap((id, i) => {
      const node = doc.nodes[id];
      if (node?.levelId !== room.levelId) {
        reject('rooms', key, 'nodeIds', i);
        return [];
      }
      const next = room.nodeIds[(i + 1) % room.nodeIds.length];
      if (next !== undefined && !edges.has(edgeKey(id, next))) reject('rooms', key, 'nodeIds', i);
      return [node.position];
    });
    if (points.length === room.nodeIds.length && !isSimplePolygon(points))
      reject('rooms', key, 'nodeIds');
  }

  const byWall = new Map<string, Array<[string, Opening]>>();
  for (const [key, opening] of Object.entries(doc.openings)) {
    const wall = Object.hasOwn(doc.walls, opening.wallId) ? doc.walls[opening.wallId] : undefined;
    if (!wall || wall.kind === 'separator') {
      reject('openings', key, 'wallId');
      continue;
    }
    const length = wallLengths.get(opening.wallId);
    const height = wall.heightMm ?? doc.levels[wall.levelId]?.heightMm;
    if (length !== undefined && opening.offsetMm + opening.widthMm > length)
      reject('openings', key, 'widthMm');
    if (height !== undefined && opening.sillMm + opening.heightMm > height)
      reject('openings', key, 'heightMm');
    const others = byWall.get(opening.wallId) ?? [];
    others.push([key, opening]);
    byWall.set(opening.wallId, others);
  }
  for (const openings of byWall.values()) {
    let end = 0;
    for (const [key, opening] of openings.sort(([, a], [, b]) => a.offsetMm - b.offsetMm)) {
      if (opening.offsetMm < end) reject('openings', key, 'offsetMm');
      end = Math.max(end, opening.offsetMm + opening.widthMm);
    }
  }

  for (const [key, zone] of Object.entries(doc.ceilingZones)) {
    if (!Object.hasOwn(doc.rooms, zone.roomId)) reject('ceilingZones', key, 'roomId');
    if (!isSimplePolygon(zone.points)) reject('ceilingZones', key, 'points');
  }
});

export function defaultLevel(projectId: string, heightMm = 2700): Level {
  return {
    id: projectId + ':L1',
    name: 'Поверх 1',
    order: 0,
    elevationMm: 0,
    heightMm,
    slabMm: 200,
  };
}

export function createEmptyProject(name: string): ProjectDocument {
  const now = new Date().toISOString();
  const id = newId();
  const level = defaultLevel(id);
  return {
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    id,
    name: Name.parse(name),
    unit: 'mm',
    createdAt: now,
    updatedAt: now,
    familyId: id,
    levels: { [level.id]: level },
    nodes: {},
    walls: {},
    rooms: {},
    openings: {},
    furniture: {},
    ceilingZones: {},
    underlays: {},
  };
}

export function parseProjectDocument(
  input: unknown,
): { ok: true; value: ProjectDocument } | { ok: false; issues: z.core.$ZodIssue[] } {
  try {
    const result = ProjectDocument.safeParse(input);
    return result.success
      ? { ok: true, value: result.data }
      : { ok: false, issues: result.error.issues };
  } catch {
    return {
      ok: false,
      issues: [{ code: 'custom', message: 'Документ не вдалося прочитати', path: [] }],
    };
  }
}
