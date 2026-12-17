import { describe, expect, it } from 'vitest';
import { fitSunShadow, renderPresets } from './lighting';

describe('lighting', () => {
  it('bounds the directional shadow in world metres even for an off-origin plan', () => {
    const { target, position, radius } = fitSunShadow(
      { minX: 10000, minY: -5000, maxX: 26000, maxY: 3000 },
      3000,
    );
    expect(target).toEqual([18, 1.5, -1]);
    expect(radius).toBeGreaterThan(Math.hypot(8, 4, 1.5));
    expect(position[1]).toBeGreaterThan(radius + target[1]);
  });

  it('caps draft and high resolution independently', () => {
    expect(renderPresets.draft).toMatchObject({ maxDpr: 1.5, shadowSize: 2048 });
    expect(renderPresets.high).toMatchObject({ maxDpr: 2, shadowSize: 4096 });
  });
});
