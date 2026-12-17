import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyProject, parseProjectDocument, type Point } from '@/domain';
import { roomAreaM2, wallAxis } from '@/geometry';
import {
  addRoomRect,
  deleteWalls,
  drawWalls,
  getDocument,
  moveNode,
  moveWall,
  redo,
  replaceDocument,
  setWallLength,
  splitWall,
  undo,
  updateRoom,
  updateWall,
} from '../../index';

const at = (x: number, y: number): Point => ({ x, y });
const level = () => Object.keys(getDocument().levels)[0]!;
const draw = (points: Point[], closed = false) => drawWalls({ levelId: level(), points, closed });
const idOf = (result: ReturnType<typeof drawWalls>) => {
  if (!result.ok) throw new Error(result.reason);
  return result.id;
};
const snapshot = () => ({ ...getDocument(), updatedAt: '' });
const valid = () => expect(parseProjectDocument(getDocument()).ok).toBe(true);
const doorOn = (wallId: string, offsetMm: number) => {
  const door = {
    id: 'door',
    wallId,
    offsetMm,
    kind: 'door' as const,
    door: { leaf: 'single' as const, hinge: 'start' as const, opensTo: 'pos' as const },
    widthMm: 800,
    heightMm: 2100,
    sillMm: 0,
  };
  expect(replaceDocument({ ...getDocument(), openings: { door } }).ok).toBe(true);
  return door;
};

beforeEach(() => {
  replaceDocument(createEmptyProject('A'));
});

describe('wall and room commands', () => {
  it('splits a cross into four segments with one shared node in one undo step', () => {
    idOf(draw([at(-1000, 0), at(1000, 0)]));
    const before = snapshot();
    idOf(draw([at(0, -1000), at(0, 1000)]));
    const after = snapshot();
    expect(
      Object.values(after.nodes).filter((node) => node.position.x === 0 && node.position.y === 0),
    ).toHaveLength(1);
    expect(Object.keys(after.walls)).toHaveLength(4);
    valid();
    undo();
    expect(snapshot()).toEqual(before);
    redo();
    expect(snapshot()).toEqual(after);
  });

  it('merges a 19 mm endpoint and makes the duplicate wall a no-op', () => {
    const id = idOf(draw([at(0, 0), at(1000, 0)]));
    expect(idOf(draw([at(1019, 0), at(0, 0)]))).toBe(id);
    expect(Object.keys(getDocument().nodes)).toHaveLength(2);
    expect(Object.keys(getDocument().walls)).toEqual([id]);
    undo();
    expect(getDocument().walls).toEqual({});
  });

  it('updates the room contour and opening offset in place at a T-junction', () => {
    const roomId = idOf(
      addRoomRect({ levelId: level(), x: 0, y: 0, widthMm: 4000, depthMm: 3000, name: 'Кухня' }),
    );
    updateRoom(roomId, { floorMaterialId: 'oak' });
    const wall = Object.values(getDocument().walls).find(
      (w) => wallAxis(getDocument(), w.id)[0].y === 0 && wallAxis(getDocument(), w.id)[1].y === 0,
    )!;
    doorOn(wall.id, 1800);
    const before = snapshot();
    const area = roomAreaM2(getDocument(), roomId);
    idOf(draw([at(1000, -7), at(1000, -1500)]));
    const opening = getDocument().openings.door!;
    expect(opening.wallId).not.toBe(wall.id);
    expect(opening.offsetMm).toBe(800);
    expect(wallAxis(getDocument(), opening.wallId)[0]).toEqual(at(1000, 0));
    expect(getDocument().rooms[roomId]).toMatchObject({ name: 'Кухня', floorMaterialId: 'oak' });
    expect(getDocument().rooms[roomId]?.nodeIds).toHaveLength(5);
    expect(roomAreaM2(getDocument(), roomId)).toBeCloseTo(area);
    valid();
    undo();
    expect(snapshot()).toEqual(before);
  });

  it('rejects a split through a doorway without changing the graph', () => {
    const wallId = idOf(draw([at(0, 0), at(4000, 0)]));
    doorOn(wallId, 1200);
    const before = snapshot();
    expect(draw([at(1700, 0), at(1700, 1000)])).toEqual({ ok: false, reason: 'openingFit' });
    expect(splitWall(wallId, 1700)).toEqual({ ok: false, reason: 'openingFit' });
    expect(snapshot()).toEqual(before);
  });

  it('moves nodes and walls, sets length and deletes dependent openings and rooms', () => {
    idOf(draw([at(0, 0), at(4000, 0), at(4000, 3000), at(0, 3000)], true));
    const doc = getDocument();
    const wall = Object.values(doc.walls).find(
      (w) => wallAxis(doc, w.id)[0].y === 0 && wallAxis(doc, w.id)[1].y === 0,
    )!;
    const room = Object.values(doc.rooms)[0]!;
    expect(moveNode(wall.endNodeId, at(4500, 0)).ok).toBe(true);
    expect(moveWall(wall.id, at(0, -500)).ok).toBe(true);
    expect(setWallLength(wall.id, 5000, 'end').ok).toBe(true);
    expect(setWallLength(wall.id, 4000, 'start').ok).toBe(true);
    expect(updateWall(wall.id, { thicknessMm: 200, heightMm: 2900 }).ok).toBe(true);
    expect(updateWall(wall.id, { heightMm: null }).ok).toBe(true);
    expect(getDocument().rooms[room.id]).toEqual(room);
    const door = doorOn(wall.id, 400);
    const before = snapshot();
    expect(deleteWalls([wall.id]).ok).toBe(true);
    expect(getDocument().rooms[room.id]).toBeUndefined();
    expect(getDocument().openings.door).toBeUndefined();
    valid();
    undo();
    expect(getDocument().openings.door).toEqual(door);
    expect(snapshot()).toEqual(before);
  });
});

it('rejects nonfinite coordinates without creating a wall at the origin', () => {
  expect(draw([at(NaN, 0), at(2000, 0)])).toEqual({ ok: false, reason: 'invalid' });
  expect(getDocument().nodes).toEqual({});
});
