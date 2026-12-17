import { it, expect } from 'vitest';
import { Furniture } from '@/domain';
import { parseCm, parseAngle, presets } from './inputs';
it('checks cm before conversion', () => {
  for (const s of ['', '220,5', '-5', '0', 'abc', '2.1', '2001', '1e2'])
    expect(parseCm(s)).toBeUndefined();
  for (const s of ['220', '220.0', '220,0']) expect(parseCm(s)).toBe(2200);
  expect(parseAngle('-0,5')).toBe(-0.5);
  expect(parseAngle('')).toBeUndefined();
});
it('contains five valid presets', () => {
  expect(presets).toHaveLength(5);
  for (const p of presets)
    Furniture.parse({
      ...p,
      levelId: 'L1',
      mount: 'floor',
      elevationMm: 0,
      id: 'x',
      position: { x: 0, y: 0 },
      rotationDeg: 0,
    });
});
