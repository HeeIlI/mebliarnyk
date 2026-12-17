import { describe, expect, it } from 'vitest';
import { createEmptyProject, type Furniture, type ProjectDocument } from '@/domain';
import {
  documentBounds,
  findCollisions,
  footprintAabb,
  isFootprintInsideRoom,
  isSimplePolygon,
  normalizeDeg,
  polygonAreaMm2,
  rectRoom,
  rectsOverlap,
  roomAreaM2,
  roomBounds,
  roomInnerPolygon,
  selectWarnings,
  snapAngle,
  snapToGrid,
  wallLengthMm,
} from './index';

function layout(x = -100, y = 0, widthMm = 2300, depthMm = 3300): ProjectDocument {
  const { room, nodes, walls } = rectRoom({ x, y, widthMm, depthMm, name: 'A' });
  return { ...createEmptyProject('A'), rooms: { [room.id]: room }, nodes, walls };
}

const sofa: Furniture = {
  id: 'A',
  levelId: 'L1',
  mount: 'floor',
  elevationMm: 0,
  categoryId: 'sofa',
  name: 'A',
  position: { x: 450, y: 350 },
  widthMm: 1000,
  depthMm: 600,
  heightMm: 650,
  rotationDeg: 0,
};

describe('rooms', () => {
  it('uses axes clockwise and clear area regardless of winding', () => {
    const doc = layout();
    const room = Object.values(doc.rooms)[0]!;
    expect(room.nodeIds.map((id) => doc.nodes[id]?.position)).toEqual([
      { x: -100, y: 0 },
      { x: 2200, y: 0 },
      { x: 2200, y: 3300 },
      { x: -100, y: 3300 },
    ]);
    const points = roomInnerPolygon(doc, room.id);
    expect(points[0]).toEqual({ x: -50, y: 50 });
    expect(roomAreaM2(doc, room.id)).toBeCloseTo(7.04);
    expect(polygonAreaMm2(points.reverse())).toBe(7040000);
    room.nodeIds.reverse();
    expect(roomAreaM2(doc, room.id)).toBeCloseTo(7.04);
    expect(roomBounds(doc, room.id)).toEqual({ minX: -100, minY: 0, maxX: 2200, maxY: 3300 });
    expect(documentBounds(doc)).toEqual({ minX: -150, minY: -50, maxX: 2250, maxY: 3350 });
  });
  it('uses each wall thickness separately', () => {
    const doc = layout();
    Object.values(doc.walls)[0]!.thicknessMm = 200;
    expect(roomInnerPolygon(doc, Object.keys(doc.rooms)[0]!)[0]).toEqual({ x: -50, y: 100 });
  });
  it('measures walls and accepts 100 m dimensions', () => {
    const doc = layout(0, 0, 3600, 4200);
    expect(Object.keys(doc.walls).map((id) => wallLengthMm(doc, id))).toEqual([
      3600, 4200, 3600, 4200,
    ]);
    const long = layout(0, 0, 100000, 100000);
    expect(roomAreaM2(long, Object.keys(long.rooms)[0]!)).toBeCloseTo(9980.01);
  });
  it.each([0, -1, 50, 300.5])('rejects bad size %s', (width) =>
    expect(() => layout(0, 0, width)).toThrow(RangeError),
  );
  it('rejects missing entities', () => {
    expect(() => wallLengthMm(layout(), 'none')).toThrow(RangeError);
    expect(() => roomBounds(layout(), 'none')).toThrow(RangeError);
  });
  it('rejects invalid polygons including non-adjacent touching edges', () => {
    const a = { x: 0, y: 0 },
      b = { x: 4, y: 4 },
      c = { x: 0, y: 4 },
      d = { x: 4, y: 0 },
      e = { x: 2, y: 0 };
    for (const p of [
      [a, b],
      [a, b, c, d],
      [a, b, b],
      [a, d, e],
      [a, d, b, e, c],
      [a, d, b, c, a],
    ]) {
      expect(isSimplePolygon(p)).toBe(false);
      expect(() => polygonAreaMm2(p)).toThrow(RangeError);
    }
    expect(polygonAreaMm2([a, d, b, { x: 2, y: 2 }, c])).toBe(12);
  });
});
describe('snap and rotation', () => {
  it('rounds halves toward +infinity, even when negative', () => {
    expect(snapToGrid({ x: -75, y: 75 })).toEqual({ x: -50, y: 100 });
    expect(snapToGrid({ x: -76, y: 12 }, 10)).toEqual({ x: -80, y: 10 });
    expect(() => snapToGrid({ x: 0, y: 0 }, 0)).toThrow(RangeError);
    expect(() => snapAngle(45, -15)).toThrow(RangeError);
  });
  it('wraps negative and large angles, preserving precision', () => {
    expect(snapAngle(-22)).toBe(345);
    expect(snapAngle(357)).toBe(0);
    expect(normalizeDeg(-721)).toBe(359);
    expect(normalizeDeg(370.375)).toBe(10.375);
  });
});
describe('collisions', () => {
  it.each([0, 90, 180, 270, 45])('maps %s° footprints', (rotationDeg) => {
    const box = footprintAabb({ ...sofa, rotationDeg });
    expect(box.maxX - box.minX).toBeCloseTo(
      rotationDeg === 45 ? 1600 / Math.SQRT2 : rotationDeg % 180 ? 600 : 1000,
    );
    expect(box.maxY - box.minY).toBeCloseTo(
      rotationDeg === 45 ? 1600 / Math.SQRT2 : rotationDeg % 180 ? 1000 : 600,
    );
  });
  it.each([0, 1, 2])('tests wall and pair overlap of %s mm', (overlap) => {
    const doc = layout();
    const A = { ...sofa, position: { x: 450 - overlap, y: 350 } };
    const B = { ...sofa, id: 'B', position: { x: A.position.x + 1000 - overlap, y: 350 } };
    doc.furniture = { A };
    expect(findCollisions(doc)).toEqual(new Set(overlap > 1 ? ['A'] : []));
    doc.furniture = { A, B };
    expect(findCollisions(doc)).toEqual(new Set(overlap > 1 ? ['A', 'B'] : []));
    expect(rectsOverlap(footprintAabb(A), footprintAabb(B))).toBe(overlap > 1);
    expect(isFootprintInsideRoom(doc, A)).toBe(overlap === 0);
    const warnings = selectWarnings(doc);
    expect(warnings.outside.has('A')).toBe(overlap > 0);
    expect(warnings.count).toBe(overlap > 1 ? 2 : overlap);
    expect(selectWarnings({ ...doc })).toBe(warnings);
    expect(selectWarnings({ ...doc, furniture: { ...doc.furniture } })).not.toBe(warnings);
  });
  it('handles empty plans and freestanding furniture', () => {
    const doc = createEmptyProject('Empty');
    expect(documentBounds(doc)).toBeNull();
    expect(findCollisions(doc)).toEqual(new Set());
    doc.furniture = { A: sofa };
    expect(documentBounds(doc)).toEqual(footprintAabb(sofa));
    expect(isFootprintInsideRoom(doc, sofa)).toBe(false);
  });
});
