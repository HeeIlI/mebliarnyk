import {
  distanceMm,
  isSimplePolygon,
  MAX_NODES,
  MAX_ROOM_NODES,
  MAX_WALLS,
  newId,
  Point,
  segmentsIntersect,
  Wall,
  type ProjectDocument,
} from '@/domain';
import {
  clampOpening,
  DEFAULT_WALL_THICKNESS_MM,
  MIN_WALL_MM,
  PARALLEL_EPSILON,
  resolvedWallHeightMm,
  roomPolygon,
  splitAt,
  wallAxis,
} from '@/geometry';
import { fail, type CommandOptions, type CommandResult } from '../../store';
import {
  copyStructure,
  detectOn,
  polygonsOverlap,
  publishStructure,
  runStructure,
} from './graphEdit';
import { cutWall, deleteWallsRecipe, drawSegment, projectPoint, roundPoint } from './wallTopology';

export type DrawWallsInput = {
  levelId: string;
  points: Point[];
  closed: boolean;
  thicknessMm?: number;
  kind?: Wall['kind'];
};

function openingFitsAfter(before: ProjectDocument, next: ProjectDocument) {
  const changed = new Set<string>();
  for (const wall of Object.values(next.walls)) {
    const old = before.walls[wall.id];
    if (
      old !== wall ||
      before.nodes[wall.startNodeId] !== next.nodes[wall.startNodeId] ||
      before.nodes[wall.endNodeId] !== next.nodes[wall.endNodeId]
    ) {
      changed.add(wall.startNodeId);
      changed.add(wall.endNodeId);
    }
  }
  if (!changed.size) return true;
  for (const opening of Object.values(next.openings)) {
    const wall = next.walls[opening.wallId];
    if (!wall || (!changed.has(wall.startNodeId) && !changed.has(wall.endNodeId))) continue;
    if (
      wall.kind === 'separator' ||
      opening.sillMm + opening.heightMm > resolvedWallHeightMm(next, wall.id)
    )
      return false;
    const [a, b] = wallAxis(next, wall.id);
    if (opening.offsetMm + opening.widthMm > distanceMm(a, b)) return false;
    const placement = clampOpening(next, opening, opening.id);
    if (!placement.reason && placement.offsetMm === opening.offsetMm) continue;
    const old = before.openings[opening.id];
    if (!old) return false;
    const previous = clampOpening(before, old, old.id);
    if (
      (placement.reason && !previous.reason) ||
      Math.abs(placement.offsetMm - opening.offsetMm) > Math.abs(previous.offsetMm - old.offsetMm)
    )
      return false;
  }
  return true;
}

export function drawWallsRecipe(
  draft: ProjectDocument,
  input: DrawWallsInput,
  heightMm?: number,
): CommandResult {
  const { levelId, points, closed } = input;
  if (!Object.hasOwn(draft.levels, levelId)) return fail('missing');
  if (points.length < (closed ? 3 : 2)) return fail('tooSmall');
  if (points.length > MAX_WALLS + 1) return fail('limit');
  if (!points.every((point) => Point.safeParse(roundPoint(point)).success)) return fail('invalid');

  const style = {
    levelId,
    thicknessMm: input.thicknessMm ?? DEFAULT_WALL_THICKNESS_MM,
    kind: input.kind ?? 'wall',
    heightMm,
    role: 'unknown' as const,
  };
  if (!Wall.safeParse({ ...style, id: 'preview', startNodeId: 'start', endNodeId: 'end' }).success)
    return fail('invalid');

  const next = copyStructure(draft);
  let id = levelId;
  const chain = closed ? [...points, points[0]] : points;
  for (const [i, a] of chain.entries()) {
    const b = chain[i + 1];
    if (!a || !b) continue;
    const result = drawSegment(next, style, a, b);
    if (!result.ok) return result;
    if (result.id !== levelId) id = result.id;
    if (Object.keys(next.nodes).length > MAX_NODES || Object.keys(next.walls).length > MAX_WALLS)
      return fail('limit');
  }
  if (id === levelId) return fail('tooSmall');
  if (Object.values(next.rooms).some((r) => r.nodeIds.length > MAX_ROOM_NODES))
    return fail('limit');
  if (!openingFitsAfter(draft, next)) return fail('openingFit');

  const changed = Object.entries(next.walls).some(([wallId, wall]) => draft.walls[wallId] !== wall);
  if (changed) {
    const detected = detectOn(next, levelId, true);
    if (!detected.ok) return detected;
  }
  publishStructure(draft, next);
  return { ok: true, id };
}

export function drawWalls(input: DrawWallsInput) {
  return runStructure('drawWalls', (draft) => drawWallsRecipe(draft, input));
}

function incompatible(doc: ProjectDocument, a: Wall, b: Wall) {
  if (a.id === b.id || a.levelId !== b.levelId) return false;
  const [p, q] = wallAxis(doc, a.id),
    [r, s] = wallAxis(doc, b.id);
  if (!segmentsIntersect(p, q, r, s)) return false;
  const shared = [a.startNodeId, a.endNodeId].find(
    (id) => id === b.startNodeId || id === b.endNodeId,
  );
  if (!shared) return true;
  const center = doc.nodes[shared]?.position;
  if (!center) return true;
  const endA = shared === a.startNodeId ? q : p;
  const endB = shared === b.startNodeId ? s : r;
  const test = projectPoint(center, endA, endB);
  return test.gap < PARALLEL_EPSILON && test.t > 0;
}

function moveNodes(
  draft: ProjectDocument,
  positions: ReadonlyMap<string, Point>,
  id: string,
): CommandResult {
  const next = copyStructure(draft);
  const moved = new Set<string>();
  for (const [nodeId, position] of positions) {
    const node = next.nodes[nodeId];
    if (!Object.hasOwn(next.nodes, nodeId) || !node) return fail('missing');
    const point = Point.safeParse(roundPoint(position));
    if (!point.success) return fail('invalid');
    if (node.position.x === point.data.x && node.position.y === point.data.y) continue;
    moved.add(nodeId);
    next.nodes[nodeId] = { ...node, position: point.data };
  }
  if (!moved.size) return { ok: true, id };

  const walls = Object.values(next.walls);
  for (const wall of walls) {
    if (!moved.has(wall.startNodeId) && !moved.has(wall.endNodeId)) continue;
    const [a, b] = wallAxis(next, wall.id);
    if (distanceMm(a, b) < MIN_WALL_MM) return fail('tooSmall');
    if (walls.some((other) => incompatible(next, wall, other))) return fail('overlap');
  }
  if (!openingFitsAfter(draft, next)) return fail('openingFit');
  const rooms = Object.values(next.rooms);
  for (const room of rooms) {
    if (!room.nodeIds.some((nodeId) => moved.has(nodeId))) continue;
    const polygon = roomPolygon(next, room.id);
    if (!isSimplePolygon(polygon)) return fail('overlap');
    if (
      rooms.some(
        (other) =>
          other.id !== room.id &&
          other.levelId === room.levelId &&
          polygonsOverlap(polygon, roomPolygon(next, other.id)) &&
          !polygonsOverlap(roomPolygon(draft, room.id), roomPolygon(draft, other.id)),
      )
    )
      return fail('overlap');
  }
  publishStructure(draft, next);
  return { ok: true, id };
}

export function moveNode(id: string, to: Point, opts?: CommandOptions) {
  return runStructure('moveNode', (draft) => moveNodeRecipe(draft, id, to), opts);
}
export function moveNodeRecipe(draft: ProjectDocument, id: string, to: Point) {
  return moveNodes(draft, new Map([[id, to]]), id);
}

export function moveWall(id: string, deltaMm: Point, opts?: CommandOptions) {
  return runStructure('moveWall', (draft) => moveWallRecipe(draft, id, deltaMm), opts);
}
export function moveWallRecipe(draft: ProjectDocument, id: string, deltaMm: Point) {
  const wall = draft.walls[id];
  if (!Object.hasOwn(draft.walls, id) || !wall) return fail('missing');
  const [a, b] = wallAxis(draft, id);
  const to = (point: Point) => ({ x: point.x + deltaMm.x, y: point.y + deltaMm.y });
  return moveNodes(
    draft,
    new Map([
      [wall.startNodeId, to(a)],
      [wall.endNodeId, to(b)],
    ]),
    id,
  );
}

export function setWallLength(id: string, lengthMm: number, keep: 'start' | 'end' | 'center') {
  return runStructure('setWallLength', (draft) => setWallLengthRecipe(draft, id, lengthMm, keep));
}
export function setWallLengthRecipe(
  draft: ProjectDocument,
  id: string,
  lengthMm: number,
  keep: 'start' | 'end' | 'center',
) {
  const wall = draft.walls[id];
  if (!Object.hasOwn(draft.walls, id) || !wall) return fail('missing');
  if (!Number.isSafeInteger(lengthMm)) return fail('invalid');
  if (lengthMm < MIN_WALL_MM) return fail('tooSmall');
  const [a, b] = wallAxis(draft, id);
  const previousLength = distanceMm(a, b);
  const delta = previousLength - lengthMm;
  const startOffset = keep === 'start' ? 0 : keep === 'end' ? delta : delta / 2;
  const axisPoint = (offset: number) => ({
    x: a.x + ((b.x - a.x) * offset) / previousLength,
    y: a.y + ((b.y - a.y) * offset) / previousLength,
  });
  return moveNodes(
    draft,
    new Map([
      [wall.startNodeId, axisPoint(startOffset)],
      [wall.endNodeId, axisPoint(startOffset + lengthMm)],
    ]),
    id,
  );
}

export function splitWall(id: string, atMm: number) {
  return runStructure('splitWall', (draft) => splitWallRecipe(draft, id, atMm));
}
export function splitWallRecipe(draft: ProjectDocument, id: string, atMm: number) {
  const wall = draft.walls[id];
  if (!Object.hasOwn(draft.walls, id) || !wall) return fail('missing');
  if (!Number.isFinite(atMm)) return fail('invalid');
  const [a, b] = wallAxis(draft, id);
  if (atMm < MIN_WALL_MM || atMm > distanceMm(a, b) - MIN_WALL_MM) return fail('tooSmall');
  if (Object.keys(draft.nodes).length >= MAX_NODES || Object.keys(draft.walls).length >= MAX_WALLS)
    return fail('limit');
  const position = roundPoint(splitAt(a, b, atMm));
  const next = copyStructure(draft);
  const node = { id: newId(), levelId: wall.levelId, position };
  next.nodes[node.id] = node;
  const result = cutWall(next, wall, node);
  if (!result.ok) return result;
  if (Object.values(next.rooms).some((r) => r.nodeIds.length > MAX_ROOM_NODES))
    return fail('limit');
  publishStructure(draft, next);
  return result;
}

type WallPatch = Partial<
  Pick<Wall, 'thicknessMm' | 'kind' | 'role' | 'finishPos' | 'finishNeg'>
> & {
  heightMm?: number | null;
};
export function updateWall(id: string, patch: WallPatch) {
  return runStructure('updateWall', (draft) => updateWallRecipe(draft, id, patch));
}
export function updateWallRecipe(
  draft: ProjectDocument,
  id: string,
  patch: WallPatch,
): CommandResult {
  const wall = draft.walls[id];
  if (!Object.hasOwn(draft.walls, id) || !wall) return fail('missing');
  const candidate = {
    ...wall,
    ...patch,
    heightMm: patch.heightMm === null ? undefined : (patch.heightMm ?? wall.heightMm),
  };
  const parsed = Wall.safeParse(candidate);
  if (!parsed.success) return fail('invalid');
  if (
    Object.keys(candidate).every((key) => candidate[key as keyof Wall] === wall[key as keyof Wall])
  )
    return { ok: true, id };
  const next = copyStructure(draft);
  next.walls[id] = parsed.data;
  if (!openingFitsAfter(draft, next)) return fail('openingFit');
  publishStructure(draft, next);
  return { ok: true, id };
}

export { deleteWallsRecipe } from './wallTopology';
export function deleteWalls(ids: string[]) {
  return runStructure('deleteWalls', (draft) => deleteWallsRecipe(draft, ids));
}
