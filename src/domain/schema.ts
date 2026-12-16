import * as z from 'zod';
import { EntityId, newId } from './ids';
import {
  MAX_COORDINATE_MM,
  MAX_FURNITURE_SIZE_MM,
  MAX_FURNITURE,
  MAX_LINE_MINOR,
  MAX_ROOMS,
  MAX_WALLS,
  SUPPORTED_SCHEMA_VERSION,
} from './limits';

export const Name = z.string().trim().min(1).max(80);
export const Mm = z.number().int().min(-MAX_COORDINATE_MM).max(MAX_COORDINATE_MM);
export type Mm = z.infer<typeof Mm>;
export const PositiveMm = z.number().int().positive();
export type PositiveMm = z.infer<typeof PositiveMm>;
export const Point = z.strictObject({ x: Mm, y: Mm });
export type Point = z.infer<typeof Point>;
export const WallNode = z.strictObject({ id: EntityId, position: Point });
export type WallNode = z.infer<typeof WallNode>;
export const Wall = z.strictObject({
  id: EntityId,
  startNodeId: EntityId,
  endNodeId: EntityId,
  thicknessMm: PositiveMm.max(MAX_COORDINATE_MM),
  heightMm: PositiveMm.max(MAX_COORDINATE_MM),
  role: z.enum(['unknown', 'user-marked-bearing', 'user-marked-partition']),
});
export type Wall = z.infer<typeof Wall>;
export const Room = z.strictObject({
  id: EntityId,
  name: Name,
  nodeIds: z.array(EntityId).min(3).max(4),
});
export type Room = z.infer<typeof Room>;
export const Opening = z.strictObject({
  id: EntityId,
  wallId: EntityId,
  kind: z.enum(['door', 'window']),
  offsetMm: PositiveMm.or(z.literal(0)),
  widthMm: PositiveMm,
  heightMm: PositiveMm,
  sillMm: PositiveMm.or(z.literal(0)),
});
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
export const Furniture = z.strictObject({
  id: EntityId,
  kind: z.enum(['bed', 'sofa', 'table', 'wardrobe', 'chair', 'custom']),
  name: Name,
  position: Point,
  rotationDeg: z.number().min(0).lt(360),
  widthMm: size,
  depthMm: size,
  heightMm: size,
  product: ProductSnapshot.optional(),
});
export type Furniture = z.infer<typeof Furniture>;

function collection<T extends z.ZodType>(schema: T, limit: number) {
  // Bound the record before Zod allocates nested objects and diagnostics.
  return z
    .unknown()
    .refine(
      (value) => {
        if (!value || typeof value !== 'object') return false;
        const keys = Object.keys(value);
        return keys.length <= limit && !keys.includes('__proto__');
      },
      { message: 'Неприпустима колекція або перевищено ліміт ' + limit },
    )
    .pipe(z.record(EntityId, schema));
}
export const ProjectDocument = z
  .strictObject({
    schemaVersion: z.literal(SUPPORTED_SCHEMA_VERSION),
    id: EntityId,
    name: Name,
    unit: z.literal('mm'),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    nodes: collection(WallNode, MAX_WALLS),
    walls: collection(Wall, MAX_WALLS),
    rooms: collection(Room, MAX_ROOMS),
    openings: collection(Opening, MAX_WALLS),
    furniture: collection(Furniture, MAX_FURNITURE),
  })
  .superRefine((doc, ctx) => {
    const reject = (...path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', path, message: 'Порушено цілісність проєкту' });
    const ids = new Set<string>();
    for (const table of ['nodes', 'walls', 'rooms', 'openings', 'furniture'] as const) {
      for (const key of Object.keys(doc[table])) {
        if (doc[table][key]?.id !== key || ids.has(key)) reject(table, key, 'id');
        ids.add(key);
      }
    }
    const edges = new Map<string, number>();
    const edgeKey = (a: string, b: string) => JSON.stringify([a, b].sort());
    for (const wall of Object.values(doc.walls)) {
      const { id, startNodeId: a, endNodeId: b } = wall;
      if (!Object.hasOwn(doc.nodes, a)) reject('walls', id, 'startNodeId');
      if (a === b || !Object.hasOwn(doc.nodes, b)) reject('walls', id, 'endNodeId');
      edges.set(edgeKey(a, b), wall.thicknessMm);
    }
    for (const { id, wallId } of Object.values(doc.openings)) {
      if (!Object.hasOwn(doc.walls, wallId)) reject('openings', id, 'wallId');
    }
    // v0 editors support only rectangular contours with four real wall axes.
    for (const { id, nodeIds } of Object.values(doc.rooms)) {
      const xs = new Set<number>(),
        ys = new Set<number>();
      const corners = new Set<string>();
      let maxThickness = 0;
      nodeIds.forEach((key, i) => {
        const current = doc.nodes[key]?.position;
        if (!current) {
          reject('rooms', id, 'nodeIds', i);
          return;
        }
        xs.add(current.x);
        ys.add(current.y);
        corners.add(current.x + ',' + current.y);
        const nextId = nodeIds[(i + 1) % nodeIds.length];
        if (nextId === undefined) return;
        const next = doc.nodes[nextId]?.position;
        const thickness = edges.get(edgeKey(key, nextId));
        if (!next || !thickness || (next.x !== current.x && next.y !== current.y))
          reject('rooms', id, 'nodeIds', i);
        else maxThickness = Math.max(maxThickness, thickness);
      });
      if (
        xs.size !== 2 ||
        ys.size !== 2 ||
        corners.size !== 4 ||
        Math.max(...xs) - Math.min(...xs) <= maxThickness ||
        Math.max(...ys) - Math.min(...ys) <= maxThickness
      )
        reject('rooms', id, 'nodeIds');
    }
  });
export type ProjectDocument = z.infer<typeof ProjectDocument>;
export function createEmptyProject(name: string): ProjectDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    id: newId(),
    name: Name.parse(name),
    unit: 'mm',
    createdAt: now,
    updatedAt: now,
    nodes: {},
    walls: {},
    rooms: {},
    openings: {},
    furniture: {},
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
