import { it, expect } from 'vitest';
import { createEmptyProject } from '@/domain';
import { getDocument, replaceDocument, undo } from './store';
import {
  addUnderlay,
  applyPlanProposal,
  calibrateUnderlay,
  proposalPoint,
  type PlanProposal,
} from './commands/structure/underlay';
it('anchors calibration, transforms accepted segments and reverses the whole proposal', () => {
  const doc = createEmptyProject('A');
  replaceDocument(doc);
  const levelId = Object.keys(doc.levels)[0] ?? '';
  const r = addUnderlay({
    name: 'A',
    levelId,
    blobId: 'b',
    origin: { x: 100, y: 200 },
    rotationDeg: 90,
    mmPerPx: 2,
    widthPx: 500,
    heightPx: 500,
    opacity: 0.6,
    visible: true,
    locked: false,
    mime: 'image/png',
  });
  if (!r.ok) throw Error();
  const u = getDocument().underlays[r.id];
  if (!u) throw Error();
  expect(proposalPoint(u, 1, { x: 300, y: 0 })).toEqual({ x: 100, y: 800 });
  expect(calibrateUnderlay(u, { x: 100, y: 400 }, { x: 100, y: 800 }, 800)).toEqual({
    mmPerPx: 4,
    origin: { x: 100, y: 0 },
  });
  const p: PlanProposal = {
    confidence: 1,
    scaleSource: 'given',
    mmPerPx: 1,
    walls: [
      { a: { x: 0, y: 0 }, b: { x: 2000, y: 0 }, thicknessMm: 100, confidence: 1 },
      { a: { x: 2000, y: 0 }, b: { x: 2000, y: 1000 }, thicknessMm: 100, confidence: 1 },
    ],
    rooms: [],
    warnings: [],
    openings: [{ wall: 0, kind: 'passage', offsetMm: 300, widthMm: 400, confidence: 1 }],
  };
  const before = getDocument();
  expect(applyPlanProposal(levelId, u.id, p, { walls: [0], openings: [0], rooms: [] }).ok).toBe(
    true,
  );
  expect(Object.keys(getDocument().walls)).toHaveLength(1);
  expect(Object.values(getDocument().openings)[0]).toMatchObject({ offsetMm: 600, widthMm: 800 });
  undo();
  expect(getDocument()).toEqual({ ...before, updatedAt: getDocument().updatedAt });
});
