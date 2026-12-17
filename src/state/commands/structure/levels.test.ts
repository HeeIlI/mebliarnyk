import { beforeEach, expect, it } from 'vitest';
import apartment from '../../../../fixtures/v1/apartment-2-levels.json';
import { createEmptyProject, parseProjectDocument, ProjectDocument } from '@/domain';
import { getDocument, redo, replaceDocument, undo } from '../../store';
import { addCeilingZone, addLevel, deleteLevel, reorderLevel, updateLevel } from './levels';

const first = 'apartment:L1';
const second = 'apartment:L2';

beforeEach(() => {
  replaceDocument(ProjectDocument.parse(apartment));
});

it('copies only exterior walls with fresh IDs, no openings, and a derived elevation', () => {
  const before = getDocument();
  const result = addLevel({ copyFrom: first, copy: 'outline' });
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const after = getDocument();
  expect(after.levels[result.id]).toMatchObject({ order: 2, elevationMm: 5800 });
  const copied = Object.values(after.walls).filter((wall) => wall.levelId === result.id);
  expect(copied).toHaveLength(6);
  expect(copied.every((wall) => wall.kind === 'wall' && !before.walls[wall.id])).toBe(true);
  expect(after.openings).toEqual(before.openings);
  expect(Object.values(after.rooms).filter((room) => room.levelId === result.id)).toHaveLength(1);
  expect(parseProjectDocument(after).ok).toBe(true);
  expect(undo().ok).toBe(true);
  expect({ ...getDocument(), updatedAt: before.updatedAt }).toEqual(before);
  expect(redo().ok).toBe(true);
  expect({ ...getDocument(), updatedAt: after.updatedAt }).toEqual(after);
});

it('removes all level-owned entities and restores them in one undo', () => {
  const before = getDocument();
  expect(deleteLevel(first)).toEqual({ ok: true, id: first });
  const after = getDocument();
  expect(after.levels[first]).toBeUndefined();
  expect(after.ceilingZones).toEqual({});
  expect(Object.values(after.nodes).every((node) => node.levelId === second)).toBe(true);
  expect(after.openings['door-1']).toBeUndefined();
  expect(Object.values(after.furniture)).toHaveLength(5);
  expect(parseProjectDocument(after).ok).toBe(true);
  expect(deleteLevel(second)).toEqual({ ok: false, reason: 'lastLevel' });
  undo();
  expect({ ...getDocument(), updatedAt: before.updatedAt }).toEqual(before);
});

it('reorders levels and refuses a height that invalidates an inherited opening', () => {
  expect(reorderLevel(second, 0).ok).toBe(true);
  expect(getDocument().levels[second]?.order).toBe(0);
  expect(getDocument().levels[first]?.order).toBe(1);
  expect(updateLevel(first, { heightMm: 1000 })).toEqual({ ok: false, reason: 'invalid' });
});

it('clips a ceiling zone at the inner wall face and rejects a disjoint zone', () => {
  const roomId = first + '-room';
  const rectangle = [
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
    { x: 1000, y: 1000 },
    { x: 0, y: 1000 },
  ];
  const result = addCeilingZone({ roomId, points: rectangle, dropMm: 150, lightStrip: false });
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(getDocument().ceilingZones[result.id]?.points).toContainEqual({ x: 75, y: 75 });
  expect(
    addCeilingZone({
      roomId,
      points: rectangle.map((p) => ({ ...p, x: p.x - 2000 })),
      dropMm: 150,
      lightStrip: false,
    }),
  ).toEqual({ ok: false, reason: 'outsideRoom' });
});

it('rejects deleting the initial level of an empty document', () => {
  const doc = createEmptyProject('Дім');
  replaceDocument(doc);
  expect(deleteLevel(doc.id + ':L1')).toEqual({ ok: false, reason: 'lastLevel' });
});
