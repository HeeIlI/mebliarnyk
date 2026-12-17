import { MAX_ROOMS, Name, newId, Room, type Point, type ProjectDocument } from '@/domain';
import { findFaces, MIN_ROOM_SIZE_MM, NODE_MERGE_MM, roomPolygon } from '@/geometry';
import { execute, fail, getDocument, type CommandResult } from '../../store';
import { useTransientStore } from '../../transient';
import {
  contourEdges,
  contourKey,
  copyStructure,
  detectOn,
  edgeKey,
  polygonsOverlap,
  publishStructure,
  removeRoom,
  runStructure,
} from './graphEdit';
import { deleteWallsRecipe, drawWallsRecipe } from './walls';

type Rect = Point & {
  levelId: string;
  widthMm: number;
  depthMm: number;
  name?: string;
  thicknessMm?: number;
  heightMm?: number;
};

export function addRoomRectRecipe(draft: ProjectDocument, input: Rect): CommandResult {
  const { levelId, x, y, widthMm, depthMm, thicknessMm, heightMm } = input;
  if (![x, y, widthMm, depthMm].every(Number.isSafeInteger)) return fail('invalid');
  if (widthMm < MIN_ROOM_SIZE_MM || depthMm < MIN_ROOM_SIZE_MM) return fail('tooSmall');
  const count = Object.keys(draft.rooms).length;
  if (count >= MAX_ROOMS) return fail('limit');
  const name = Name.safeParse(input.name ?? 'Кімната ' + (count + 1));
  if (!name.success) return fail('invalid');
  const right = x + widthMm,
    bottom = y + depthMm;
  const points = [
    { x, y },
    { x: right, y },
    { x: right, y: bottom },
    { x, y: bottom },
  ];
  if (
    Object.values(draft.rooms).some(
      (room) => room.levelId === levelId && polygonsOverlap(points, roomPolygon(draft, room.id)),
    )
  )
    return fail('overlap');

  const next = copyStructure(draft);
  const walls = drawWallsRecipe(next, { levelId, points, closed: true, thicknessMm }, heightMm);
  if (!walls.ok) return walls;
  const near = (a: number, b: number) => Math.abs(a - b) <= NODE_MERGE_MM;
  const nodeIds = findFaces(next, levelId).find((face) => {
    const polygon = face.flatMap((id) => next.nodes[id]?.position ?? []);
    return (
      points.every((corner) => polygon.some((p) => near(corner.x, p.x) && near(corner.y, p.y))) &&
      polygon.every((p, i) => {
        const q = polygon[(i + 1) % polygon.length] ?? p;
        return (
          [x, right].some((edge) => near(p.x, edge) && near(q.x, edge)) ||
          [y, bottom].some((edge) => near(p.y, edge) && near(q.y, edge))
        );
      })
    );
  });
  if (!nodeIds) return fail('overlap');
  const key = contourKey(nodeIds);
  const found = Object.values(next.rooms).find(
    (room) => room.levelId === levelId && contourKey(room.nodeIds) === key,
  );
  const id = found?.id ?? newId();
  if (!found && Object.keys(next.rooms).length >= MAX_ROOMS) return fail('limit');
  next.rooms[id] = { ...found, id, levelId, name: name.data, nodeIds };
  publishStructure(draft, next);
  return { ok: true, id };
}

export function addRoomRect(input: Rect) {
  const result = runStructure('addRoomRect', (draft) => addRoomRectRecipe(draft, input));
  if (result.ok) useTransientStore.getState().select([result.id]);
  return result;
}

export function addRoom(input: Omit<Rect, 'levelId'> & { levelId?: string }) {
  const doc = getDocument();
  const levelId =
    input.levelId ??
    useTransientStore.getState().activeLevelId ??
    Object.values(doc.levels).sort((a, b) => a.order - b.order)[0]?.id;
  return levelId ? addRoomRect({ ...input, levelId }) : fail('missing');
}

export function detectRoomsRecipe(draft: ProjectDocument, levelId: string) {
  if (!Object.hasOwn(draft.levels, levelId)) return fail('missing');
  const next = copyStructure(draft);
  const result = detectOn(next, levelId);
  if (result.ok) publishStructure(draft, next);
  return result;
}
export function detectRooms(levelId: string) {
  return runStructure('detectRooms', (draft) => detectRoomsRecipe(draft, levelId));
}

type RoomPatch = Partial<
  Pick<
    Room,
    'name' | 'type' | 'floorMaterialId' | 'wallMaterialId' | 'ceilingHeightMm' | 'ceilingMaterialId'
  >
>;
export function updateRoomRecipe(
  draft: ProjectDocument,
  id: string,
  patch: RoomPatch,
): CommandResult {
  const room = draft.rooms[id];
  if (!Object.hasOwn(draft.rooms, id) || !room) return fail('missing');
  const parsed = Room.safeParse({ ...room, ...patch });
  if (!parsed.success) return fail('invalid');
  for (const key of Object.keys(patch) as (keyof RoomPatch)[]) {
    if (parsed.data[key] !== room[key]) Object.assign(room, { [key]: parsed.data[key] });
  }
  return { ok: true, id };
}
export function updateRoom(id: string, patch: RoomPatch) {
  return runStructure('updateRoom', (draft) => updateRoomRecipe(draft, id, patch));
}
export function renameRoom(id: string, name: string) {
  return updateRoom(id, { name });
}

export function deleteRoomRecipe(draft: ProjectDocument, id: string): CommandResult {
  const room = draft.rooms[id];
  if (!Object.hasOwn(draft.rooms, id) || !room) return fail('missing');
  const edges = contourEdges(room.nodeIds);
  for (const other of Object.values(draft.rooms)) {
    if (other.id === id || other.levelId !== room.levelId) continue;
    for (const edge of contourEdges(other.nodeIds)) edges.delete(edge);
  }
  const ids = Object.values(draft.walls)
    .filter(
      (wall) =>
        wall.levelId === room.levelId && edges.has(edgeKey(wall.startNodeId, wall.endNodeId)),
    )
    .map((wall) => wall.id);
  removeRoom(draft, id);
  deleteWallsRecipe(draft, ids);
  return { ok: true, id };
}
export function deleteRoom(id: string) {
  return runStructure('deleteRoom', (draft) => deleteRoomRecipe(draft, id));
}
export function renameProject(name: string): CommandResult {
  const result = Name.safeParse(name);
  if (!result.success) return fail('invalid');
  return execute('renameProject', (draft) => {
    draft.name = result.data;
  });
}
