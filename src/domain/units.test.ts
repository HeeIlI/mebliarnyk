import { describe, expect, it } from 'vitest';
import { isMm, metersToMm, mm2ToM2, mmToMeters } from './units';

describe('units (ADR-3)', () => {
  it('converts 2.2 m to exactly 2200 mm', () => {
    expect(metersToMm(2.2)).toBe(2200);
  });

  it('rounds float noise to whole millimetres', () => {
    expect(metersToMm(0.1 + 0.2)).toBe(300);
  });

  it('gives 7.04 m² for a 2200 × 3200 mm room', () => {
    expect(mm2ToM2(2200 * 3200)).toBeCloseTo(7.04, 10);
  });

  it('converts millimetres to three.js metres', () => {
    expect(mmToMeters(2700)).toBe(2.7);
  });

  it('rejects non-finite input instead of inventing a value', () => {
    expect(() => metersToMm(Number.NaN)).toThrow(RangeError);
    expect(() => mmToMeters(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('accepts only integer millimetres as document lengths', () => {
    expect(isMm(2200)).toBe(true);
    expect(isMm(-150)).toBe(true);
    expect(isMm(2200.5)).toBe(false);
  });
});
