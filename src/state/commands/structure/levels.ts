import {
  CeilingZone,
  Level,
  MAX_CEILING_ZONES,
  MAX_LEVELS,
  MAX_NODES,
  MAX_WALLS,
  newId,
  type ProjectDocument,
} from '@/domain';
import { clipZoneToRoom, levelOutline } from '@/geometry';
import { execute, fail, type CommandResult } from '../../store';
import { copyStructure, detectOn, publishStructure } from './graphEdit';

type AddLevelInput = { name?: string; copyFrom?: string; copy?: 'none' | 'outline' | 'walls' };
type LevelPatch = Partial<Pick<Level, 'name' | 'elevationMm' | 'heightMm' | 'slabMm'>>;
type ZoneInput = Omit<CeilingZone, 'id'>;

function apply(label: string, recipe: (doc: ProjectDocument) => CommandResult): CommandResult {
  const result: { current: CommandResult } = { current: fail('invalid') };
  execute(label, (draft) => {
    result.current = recipe(draft);
  });
  return result.current;
}

const orderedLevels = (doc: ProjectDocument) =>
  Object.values(doc.levels).sort((a, b) => a.order - b.order);

export function addLevelRecipe(doc: ProjectDocument, input: AddLevelInput): CommandResult {
  const levels = orderedLevels(doc);
  if (levels.length >= MAX_LEVELS) return fail('limit');
  const previous = levels.at(-1);
  const source = input.copyFrom ?? previous?.id;
  if (source && !Object.hasOwn(doc.levels, source)) return fail('missing');
  const copy = input.copy ?? 'none';
  const walls =
    !source || copy === 'none'
      ? []
      : copy === 'outline'
        ? levelOutline(doc, source)
        : Object.values(doc.walls).filter((wall) => wall.levelId === source);
  const nodeIds = new Set(walls.flatMap(({ startNodeId, endNodeId }) => [startNodeId, endNodeId]));
  if (
    Object.keys(doc.nodes).length + nodeIds.size > MAX_NODES ||
    Object.keys(doc.walls).length + walls.length > MAX_WALLS
  )
    return fail('limit');
  const id = newId();
  const order = (previous?.order ?? -1) + 1;
  const slabMm = 200;
  const parsed = Level.safeParse({
    id,
    order,
    slabMm,
    heightMm: previous?.heightMm ?? 2700,
    name: input.name ?? 'Поверх ' + String(order + 1),
    elevationMm: previous ? previous.elevationMm + previous.heightMm + slabMm : 0,
  });
  if (!parsed.success) return fail('invalid');

  const next = copyStructure(doc);
  next.levels = { ...doc.levels, [id]: parsed.data };
  const newNodes = new Map<string, string>();
  for (const oldId of nodeIds) {
    const node = doc.nodes[oldId];
    if (!node) continue;
    const nodeId = newId();
    newNodes.set(oldId, nodeId);
    next.nodes[nodeId] = { ...node, id: nodeId, levelId: id };
  }
  for (const wall of walls) {
    const startNodeId = newNodes.get(wall.startNodeId);
    const endNodeId = newNodes.get(wall.endNodeId);
    if (!startNodeId || !endNodeId) continue;
    const wallId = newId();
    next.walls[wallId] = { ...wall, id: wallId, levelId: id, startNodeId, endNodeId };
  }
  if (walls.length) {
    const detected = detectOn(next, id);
    if (!detected.ok) return detected;
  }
  doc.levels[id] = parsed.data;
  publishStructure(doc, next);
  return { ok: true, id };
}

export function updateLevelRecipe(
  doc: ProjectDocument,
  id: string,
  patch: LevelPatch,
): CommandResult {
  const level = Object.hasOwn(doc.levels, id) ? doc.levels[id] : undefined;
  if (!level) return fail('missing');
  const parsed = Level.safeParse({ ...level, ...patch, id, order: level.order });
  if (!parsed.success) return fail('invalid');
  if (
    parsed.data.heightMm !== level.heightMm &&
    Object.values(doc.openings).some((opening) => {
      const wall = doc.walls[opening.wallId];
      return (
        wall?.levelId === id &&
        wall.heightMm === undefined &&
        opening.sillMm + opening.heightMm > parsed.data.heightMm
      );
    })
  )
    return fail('invalid');
  Object.assign(level, parsed.data);
  return { ok: true, id };
}

export function reorderLevelRecipe(
  doc: ProjectDocument,
  id: string,
  toOrder: number,
): CommandResult {
  const levels = orderedLevels(doc);
  const index = levels.findIndex((level) => level.id === id);
  const level = levels[index];
  if (!level) return fail('missing');
  if (!Number.isInteger(toOrder) || toOrder < 0 || toOrder >= levels.length) return fail('invalid');
  if (index === toOrder) return { ok: true, id };
  levels.splice(index, 1);
  levels.splice(toOrder, 0, level);
  levels.forEach((current, order) => {
    current.order = order;
  });
  return { ok: true, id };
}

export function deleteLevelRecipe(doc: ProjectDocument, id: string): CommandResult {
  if (!Object.hasOwn(doc.levels, id)) return fail('missing');
  if (Object.keys(doc.levels).length <= 1) return fail('lastLevel');
  for (const opening of Object.values(doc.openings))
    if (doc.walls[opening.wallId]?.levelId === id) delete doc.openings[opening.id];
  for (const zone of Object.values(doc.ceilingZones))
    if (doc.rooms[zone.roomId]?.levelId === id) delete doc.ceilingZones[zone.id];
  for (const key of ['nodes', 'walls', 'rooms', 'furniture', 'underlays'] as const) {
    const table: Record<string, { levelId: string }> = doc[key];
    for (const [entityId, entity] of Object.entries(table))
      if (entity.levelId === id) delete table[entityId];
  }
  delete doc.levels[id];
  return { ok: true, id };
}

function upsertZone(doc: ProjectDocument, id: string, input: ZoneInput): CommandResult {
  const parsed = CeilingZone.safeParse({ ...input, id });
  if (!parsed.success) return fail('invalid');
  const zone = parsed.data;
  if (!Object.hasOwn(doc.rooms, zone.roomId)) return fail('missing');
  const points = clipZoneToRoom(doc, zone.roomId, zone.points);
  if (points.length === 0) return fail('outsideRoom');
  const clipped = CeilingZone.safeParse({ ...zone, points });
  if (!clipped.success) return fail('limit');
  const old = doc.ceilingZones[id];
  if (JSON.stringify(old) !== JSON.stringify(clipped.data)) doc.ceilingZones[id] = clipped.data;
  return { ok: true, id };
}

export function addCeilingZoneRecipe(doc: ProjectDocument, input: ZoneInput): CommandResult {
  if (Object.keys(doc.ceilingZones).length >= MAX_CEILING_ZONES) return fail('limit');
  return upsertZone(doc, newId(), input);
}

export function updateCeilingZoneRecipe(
  doc: ProjectDocument,
  id: string,
  patch: Partial<ZoneInput>,
): CommandResult {
  const zone = Object.hasOwn(doc.ceilingZones, id) ? doc.ceilingZones[id] : undefined;
  return zone ? upsertZone(doc, id, { ...zone, ...patch }) : fail('missing');
}

export function deleteCeilingZonesRecipe(doc: ProjectDocument, ids: string[]): CommandResult {
  if (ids.some((id) => !Object.hasOwn(doc.ceilingZones, id))) return fail('missing');
  ids.forEach((id) => {
    delete doc.ceilingZones[id];
  });
  return { ok: true, id: ids[0] ?? doc.id };
}

export const addLevel = (input: AddLevelInput) =>
  apply('addLevel', (doc) => addLevelRecipe(doc, input));
export const updateLevel = (id: string, patch: LevelPatch) =>
  apply('updateLevel', (doc) => updateLevelRecipe(doc, id, patch));
export const reorderLevel = (id: string, toOrder: number) =>
  apply('reorderLevel', (doc) => reorderLevelRecipe(doc, id, toOrder));
export const deleteLevel = (id: string) =>
  apply('deleteLevel', (doc) => deleteLevelRecipe(doc, id));
export const addCeilingZone = (input: ZoneInput) =>
  apply('addCeilingZone', (doc) => addCeilingZoneRecipe(doc, input));
export const updateCeilingZone = (id: string, patch: Partial<ZoneInput>) =>
  apply('updateCeilingZone', (doc) => updateCeilingZoneRecipe(doc, id, patch));
export const deleteCeilingZones = (ids: string[]) =>
  apply('deleteCeilingZones', (doc) => deleteCeilingZonesRecipe(doc, ids));
