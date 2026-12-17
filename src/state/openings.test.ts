import { it, expect } from 'vitest';
import { createEmptyProject, type Opening } from '@/domain';
import { addRoom, getDocument, replaceDocument, undo, redo } from '@/state';
import {
  addOpening,
  moveOpening,
  flipDoor,
  deleteOpenings,
  updateOpening,
} from './commands/structure/openings';
import { openingAt, clampOpening, doorSwing, wallSolids, openingWarnings } from '@/geometry';
it('projects along the axis, clamps at the inner corner and exports clear apertures', () => {
  replaceDocument(createEmptyProject('A'));
  addRoom({ x: 0, y: 0, widthMm: 4000, depthMm: 3000 });
  const doc = getDocument(),
    wall = Object.values(doc.walls)[0];
  if (!wall) throw Error();
  const door: Omit<Opening, 'id'> = {
    kind: 'door',
    wallId: wall.id,
    widthMm: 800,
    heightMm: 2100,
    sillMm: 0,
    offsetMm: 300,
    door: { leaf: 'single', hinge: 'start', opensTo: 'pos' },
  };
  expect(openingAt(doc, wall.id, { x: 300, y: -10 })).toBeCloseTo(300);
  expect(clampOpening(doc, { ...door, offsetMm: 0 }).offsetMm).toBe(100);
  const result = addOpening(door);
  if (!result.ok) throw Error(result.reason);
  const id = result.id;
  expect(doorSwing(getDocument(), id).length).toBeGreaterThan(10);
  expect(openingWarnings(getDocument()).size).toBe(0);
  expect(addOpening(door)).toEqual({ ok: false, reason: 'openingOverlap' });
  expect(
    wallSolids(getDocument(), wall.levelId).find((s) => s.wallId === wall.id)?.openings,
  ).toEqual([{ id, fromMm: 300, toMm: 1100, sillMm: 0, headMm: 2100 }]);
  expect(updateOpening(id, { heightMm: 4000 }).ok).toBe(false);
  expect(flipDoor(id, 'side').ok).toBe(true);
  expect(moveOpening(id, { offsetMm: 1200 }).ok).toBe(true);
  const before = getDocument().openings;
  deleteOpenings([id]);
  undo();
  expect(getDocument().openings).toEqual(before);
  redo();
  expect(getDocument().openings).toEqual({});
});
