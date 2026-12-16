import { expect, it } from 'vitest';
import { worldToScreen, screenToWorld, zoomAround, normalizeRect, fitBounds } from './viewport';
const viewport = { offsetX: 74, offsetY: -52, scale: 0.08 };
it('maps plan points both ways with no integer truncation', () => {
  const p = { x: -155.5, y: 2150 };
  const back = screenToWorld(viewport, worldToScreen(viewport, p));
  expect(back.x).toBeCloseTo(p.x);
  expect(back.y).toBeCloseTo(p.y);
});
it('fits all corners with 10% margin and centres the plan', () => {
  const view = fitBounds(
    { minX: -500, minY: 0, maxX: 500, maxY: 500 },
    { width: 600, height: 400 },
  );
  expect(worldToScreen(view, { x: 0, y: 250 })).toEqual({ x: 300, y: 200 });
  expect(worldToScreen(view, { x: 500, y: 250 }).x).toBe(540);
  expect(fitBounds(null, { width: 500, height: 450 }).scale).toBeGreaterThan(0);
});
it('pins the cursor at any zoom including the limits', () => {
  const cursor = { x: 100, y: 120 };
  for (const factor of [0.001, 1.2, 500]) {
    const next = zoomAround(viewport, cursor, factor);
    expect(next.scale).toBe(Math.max(0.02, Math.min(2, factor * viewport.scale)));
    const p = worldToScreen(next, screenToWorld(viewport, cursor));
    expect(p.x).toBeCloseTo(cursor.x);
    expect(p.y).toBeCloseTo(cursor.y);
  }
});
it('normalizes upward and leftward rectangles', () => {
  expect(normalizeRect({ x: 300, y: 500 }, { x: -100, y: 200 })).toEqual({
    x: -100,
    y: 200,
    widthMm: 400,
    depthMm: 300,
  });
});
