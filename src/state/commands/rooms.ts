import { MAX_ROOMS, MAX_WALLS, Name, Wall, WallNode, type Room } from '@/domain';
import { MIN_ROOM_SIZE_MM, rectRoom, roomBounds, rectsOverlap } from '@/geometry';
import { execute, fail, getDocument, type CommandResult } from '../store';
import { useTransientStore } from '../transient';

type Rect = Omit<Parameters<typeof rectRoom>[0], 'name'> & { name?: string };
export function addRoom(rect: Rect): CommandResult {
  const doc = getDocument();
  const ids = Object.keys(doc.rooms);
  if (
    ids.length >= MAX_ROOMS ||
    Object.keys(doc.nodes).length > MAX_WALLS - 4 ||
    Object.keys(doc.walls).length > MAX_WALLS - 4
  )
    return fail('limit');
  const name = Name.safeParse(rect.name ?? 'Кімната ' + String(ids.length + 1));
  if (!name.success) return fail('invalid');
  const { x, y, widthMm, depthMm } = rect;
  if (widthMm < MIN_ROOM_SIZE_MM || depthMm < MIN_ROOM_SIZE_MM) return fail('tooSmall');
  let entities: ReturnType<typeof rectRoom>;
  try {
    entities = rectRoom({ ...rect, name: name.data });
  } catch {
    return fail('invalid');
  }
  const { nodes, walls, room } = entities;
  if (
    !Object.values(nodes).every((n) => WallNode.safeParse(n).success) ||
    !Object.values(walls).every((w) => Wall.safeParse(w).success)
  )
    return fail('invalid');
  const bounds = { minX: x, minY: y, maxX: x + widthMm, maxY: y + depthMm };
  if (ids.some((id) => rectsOverlap(bounds, roomBounds(doc, id)))) return fail('overlap');
  execute('addRoom', (draft) => {
    Object.assign(draft.nodes, nodes);
    Object.assign(draft.walls, walls);
    draft.rooms[room.id] = room;
  });
  useTransientStore.getState().select([room.id]);
  return { ok: true, id: room.id };
}

function hasEdge(room: Room, a: string, b: string) {
  const index = room.nodeIds.indexOf(a);
  const n = room.nodeIds.length;
  return (
    index >= 0 && (room.nodeIds[(index + 1) % n] === b || room.nodeIds[(index + n - 1) % n] === b)
  );
}

export function deleteRoom(id: string): CommandResult {
  const doc = getDocument();
  const room = doc.rooms[id];
  if (!Object.hasOwn(doc.rooms, id) || !room) return fail('missing');
  const others = Object.values(doc.rooms).filter((r) => r.id !== id);
  const retained = new Set(others.flatMap((r) => r.nodeIds));
  const removed = new Set<string>();
  for (const wall of Object.values(doc.walls)) {
    const { startNodeId: a, endNodeId: b } = wall;
    if (hasEdge(room, a, b) && !others.some((r) => hasEdge(r, a, b))) removed.add(wall.id);
    else {
      retained.add(a);
      retained.add(b);
    }
  }
  execute('deleteRoom', (draft) => {
    delete draft.rooms[id];
    for (const node of room.nodeIds) if (!retained.has(node)) delete draft.nodes[node];
    for (const wall of removed) delete draft.walls[wall];
    for (const opening of Object.values(doc.openings))
      if (removed.has(opening.wallId)) delete draft.openings[opening.id];
  });
  return { ok: true, id };
}
export function renameRoom(id: string, name: string): CommandResult {
  if (!Object.hasOwn(getDocument().rooms, id)) return fail('missing');
  const result = Name.safeParse(name);
  if (!result.success) return fail('invalid');
  execute('renameRoom', (draft) => {
    const room = draft.rooms[id];
    if (room) room.name = result.data;
  });
  return { ok: true, id };
}
export function renameProject(name: string): CommandResult {
  const result = Name.safeParse(name);
  if (!result.success) return fail('invalid');
  return execute('renameProject', (draft) => {
    draft.name = result.data;
  });
}
