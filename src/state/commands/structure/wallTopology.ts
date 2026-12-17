import {
  distanceMm,
  newId,
  type Point,
  type ProjectDocument,
  type Wall,
  type WallNode,
} from '@/domain';
import {
  intersectSegments,
  MIN_WALL_MM,
  NODE_MERGE_MM,
  ON_WALL_MM,
  PARALLEL_EPSILON,
  wallAxis,
} from '@/geometry';
import { fail, type CommandResult } from '../../store';
import { contourEdges, edgeKey, removeRoom } from './graphEdit';

export function roundPoint({ x, y }: Point): Point {
  return { x: Math.round(x), y: Math.round(y) };
}

export function projectPoint(a: Point, b: Point, p: Point) {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const squareLength = x * x + y * y;
  const t = squareLength ? ((p.x - a.x) * x + (p.y - a.y) * y) / squareLength : 0;
  const point = { x: a.x + x * t, y: a.y + y * t };
  return { point, t, gap: distanceMm(p, point), offset: t * Math.sqrt(squareLength) };
}

function makeNode(doc: ProjectDocument, levelId: string, point: Point): WallNode {
  const node = { id: newId(), levelId, position: roundPoint(point) };
  doc.nodes[node.id] = node;
  return node;
}

export function cutWall(doc: ProjectDocument, wall: Wall, node: WallNode): CommandResult {
  const [a, b] = wallAxis(doc, wall.id);
  if (distanceMm(a, node.position) < MIN_WALL_MM || distanceMm(b, node.position) < MIN_WALL_MM)
    return fail('tooSmall');
  const second = { ...wall, id: newId(), startNodeId: node.id };
  const cut = projectPoint(a, b, node.position).offset;
  for (const opening of Object.values(doc.openings)) {
    if (opening.wallId !== wall.id) continue;
    if (opening.offsetMm + opening.widthMm <= cut) {
      if (opening.offsetMm + opening.widthMm > distanceMm(a, node.position))
        return fail('openingFit');
      continue;
    }
    if (opening.offsetMm < cut) return fail('openingFit');
    const offsetMm = Math.max(0, Math.round(opening.offsetMm - cut));
    if (offsetMm + opening.widthMm > distanceMm(node.position, b)) return fail('openingFit');
    doc.openings[opening.id] = { ...opening, wallId: second.id, offsetMm };
  }
  doc.walls[wall.id] = { ...wall, endNodeId: node.id };
  doc.walls[second.id] = second;
  const key = edgeKey(wall.startNodeId, wall.endNodeId);
  for (const room of Object.values(doc.rooms)) {
    if (room.levelId !== wall.levelId) continue;
    const index = room.nodeIds.findIndex(
      (id, i) => edgeKey(id, room.nodeIds[(i + 1) % room.nodeIds.length] ?? id) === key,
    );
    if (index >= 0) {
      doc.rooms[room.id] = {
        ...room,
        nodeIds: [...room.nodeIds.slice(0, index + 1), node.id, ...room.nodeIds.slice(index + 1)],
      };
    }
  }
  return { ok: true, id: second.id };
}

type NodeResult = { node: WallNode } | { error: CommandResult };
function resolveNode(doc: ProjectDocument, levelId: string, point: Point): NodeResult {
  let bestNode: WallNode | undefined;
  let gap = NODE_MERGE_MM;
  for (const node of Object.values(doc.nodes)) {
    if (node.levelId !== levelId) continue;
    const d = distanceMm(node.position, point);
    if (d < gap || (d === gap && (!bestNode || node.id < bestNode.id))) {
      bestNode = node;
      gap = d;
    }
  }
  if (bestNode) return { node: bestNode };

  let best: { wall: Wall; point: Point } | undefined;
  gap = ON_WALL_MM;
  for (const wall of Object.values(doc.walls)) {
    if (wall.levelId !== levelId) continue;
    const [a, b] = wallAxis(doc, wall.id);
    const hit = projectPoint(a, b, point);
    if (hit.t <= 0 || hit.t >= 1) continue;
    if (hit.gap < gap || (hit.gap === gap && (!best || wall.id < best.wall.id))) {
      best = { wall, point: hit.point };
      gap = hit.gap;
    }
  }
  if (!best) return { node: makeNode(doc, levelId, point) };
  const node = makeNode(doc, levelId, best.point);
  const cut = cutWall(doc, best.wall, node);
  return cut.ok ? { node } : { error: cut };
}

type Style = Omit<Wall, 'id' | 'startNodeId' | 'endNodeId'>;
export function drawSegment(doc: ProjectDocument, style: Style, p: Point, q: Point): CommandResult {
  const { levelId } = style;
  const start = resolveNode(doc, levelId, p);
  if ('error' in start) return start.error;
  const end = resolveNode(doc, levelId, q);
  if ('error' in end) return end.error;
  if (start.node.id === end.node.id) return { ok: true, id: levelId };

  const a = start.node.position;
  const b = end.node.position;
  const stops = new Map<string, number>([
    [start.node.id, 0],
    [end.node.id, 1],
  ]);
  const walls = Object.values(doc.walls).filter((wall) => wall.levelId === levelId);
  for (const wall of walls) {
    const [c, d] = wallAxis(doc, wall.id);
    const join = intersectSegments(a, b, c, d);
    if (!join) {
      // Existing endpoints also partition a collinear run so reused edges stay unique.
      for (const [id, point] of [
        [wall.startNodeId, c],
        [wall.endNodeId, d],
      ] as const) {
        const { t, gap } = projectPoint(a, b, point);
        if (t > 0 && t < 1 && gap < PARALLEL_EPSILON) stops.set(id, t);
      }
      continue;
    }
    const { t } = projectPoint(a, b, join);
    const intersection = roundPoint(join);
    const node =
      [start.node, end.node, doc.nodes[wall.startNodeId], doc.nodes[wall.endNodeId]].find(
        (candidate) => candidate && distanceMm(candidate.position, intersection) === 0,
      ) ??
      [...stops.keys()]
        .map((id) => doc.nodes[id])
        .find((candidate) => candidate && distanceMm(candidate.position, intersection) === 0) ??
      makeNode(doc, levelId, intersection);
    if (node.id !== wall.startNodeId && node.id !== wall.endNodeId) {
      const cut = cutWall(doc, wall, node);
      if (!cut.ok) return cut;
    }
    stops.set(node.id, t);
  }
  const edgeIds = new Map(
    Object.values(doc.walls)
      .filter((wall) => wall.levelId === levelId)
      .map((wall) => [edgeKey(wall.startNodeId, wall.endNodeId), wall.id]),
  );
  const chain = [...stops].sort((a, b) => a[1] - b[1]).map(([id]) => id);
  let id = levelId;
  for (const [i, startNodeId] of chain.entries()) {
    const endNodeId = chain[i + 1];
    if (!endNodeId) break;
    const previous = edgeIds.get(edgeKey(startNodeId, endNodeId));
    if (previous) {
      id = previous;
      continue;
    }
    const from = doc.nodes[startNodeId]?.position,
      to = doc.nodes[endNodeId]?.position;
    if (!from || !to || distanceMm(from, to) < MIN_WALL_MM) return fail('tooSmall');
    id = newId();
    doc.walls[id] = { ...style, id, startNodeId, endNodeId };
  }
  return { ok: true, id };
}

export function deleteWallsRecipe(doc: ProjectDocument, ids: string[]): CommandResult {
  const first = ids[0];
  if (!first) return { ok: true, id: doc.id };
  if (ids.some((id) => !Object.hasOwn(doc.walls, id))) return fail('missing');
  const removed = new Set(ids);
  const edges = new Set<string>();
  const nodes = new Set<string>();
  for (const id of removed) {
    const wall = doc.walls[id];
    if (!wall) continue;
    edges.add(edgeKey(wall.startNodeId, wall.endNodeId));
    nodes.add(wall.startNodeId);
    nodes.add(wall.endNodeId);
    delete doc.walls[id];
  }
  for (const room of Object.values(doc.rooms)) {
    if ([...contourEdges(room.nodeIds)].some((edge) => edges.has(edge))) removeRoom(doc, room.id);
  }
  for (const opening of Object.values(doc.openings)) {
    if (removed.has(opening.wallId)) delete doc.openings[opening.id];
  }
  for (const wall of Object.values(doc.walls)) {
    nodes.delete(wall.startNodeId);
    nodes.delete(wall.endNodeId);
  }
  for (const id of nodes) delete doc.nodes[id];
  return { ok: true, id: first };
}
