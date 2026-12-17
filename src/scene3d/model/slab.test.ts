import { expect, it } from 'vitest';
import { slabGeometry } from './slab';

it('covers adjacent rooms with a 200 mm slab and omits their shared side', () => {
  const rectangle = (x: number) => [
    { x, y: 0 },
    { x: x + 1000, y: 0 },
    { x: x + 1000, y: 1000 },
    { x, y: 1000 },
  ];
  const geometry = slabGeometry([rectangle(0), rectangle(1000).reverse()], 200);
  const positions = geometry.getAttribute('position');
  expect(positions.count).toBe((8 + 6 * 2) * 3);
  for (let i = 0; i < positions.count; i += 3) {
    expect([i, i + 1, i + 2].every((j) => positions.getX(j) === 1)).toBe(false);
  }
  geometry.computeBoundingBox();
  expect(geometry.boundingBox?.max.z).toBeCloseTo(0.2);
  geometry.dispose();
});
