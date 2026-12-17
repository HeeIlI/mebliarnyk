import { Box3, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { parametricGenerators, type ParametricParameter, type Furniture } from '@/domain';
import { buildFurnitureBatches } from '../model/furnitureMeshes';
import { partsFor, geometryFor } from './generators';

const item: Furniture = {
  id: 'a',
  categoryId: 'sofa',
  name: 'S',
  levelId: 'l',
  position: { x: 0, y: 0 },
  elevationMm: 0,
  rotationDeg: 0,
  mount: 'floor',
  widthMm: 2200,
  depthMm: 950,
  heightMm: 850,
};

for (const [categoryId, spec] of Object.entries(parametricGenerators)) {
  it(`fits ${categoryId} within 1mm, with valid slots and a bounded triangle count`, () => {
    const params = Object.fromEntries(
      Object.entries<ParametricParameter>(spec.parameters).map(([k, v]) => [
        k,
        v.type === 'integer'
          ? v.max
          : v.type === 'boolean'
            ? !v.default
            : (Object.keys(v.options).find((x) => x !== v.default) ?? v.default),
      ]),
    );
    for (const [w, h, d, p] of [
      [1, 1, 1, {}],
      [2351, 847, 981, {}],
      [764, 1777, 450, params],
    ] as const) {
      const parts = partsFor({
        ...item,
        categoryId,
        widthMm: w,
        heightMm: h,
        depthMm: d,
        params: p,
      });
      const box = new Box3();
      let triangles = 0;
      for (const part of parts) {
        expect(Object.hasOwn(spec.materialSlots, part.slot)).toBe(true);
        expect(Math.min(...part.size)).toBeGreaterThan(0);
        const geometry = geometryFor(part);
        geometry.computeBoundingBox();
        const bounds = geometry.boundingBox!;
        expect(bounds.isEmpty()).toBe(false);
        const size = new Vector3(...part.size),
          center = new Vector3(...part.center);
        box.expandByPoint(bounds.min.multiply(size).add(center));
        box.expandByPoint(bounds.max.multiply(size).add(center));
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
        geometry.dispose();
      }
      expect(box.min.distanceTo(new Vector3(-w / 2, 0, -d / 2))).toBeLessThan(1);
      expect(box.max.distanceTo(new Vector3(w / 2, h, d / 2))).toBeLessThan(1);
      expect(triangles).toBeLessThanOrEqual(3000);
      expect(partsFor({ ...item, categoryId })).not.toEqual(
        partsFor({ ...item, categoryId, params }),
      );
    }
  });
}
it('reuses a model across materials, moves and parameter order, and falls back on bad parameters', () => {
  const parts = partsFor(item);
  expect(
    partsFor({
      ...item,
      id: 'b',
      materials: { legs: 'metal-black' },
      params: { legs: 'wood', seats: 3 },
    }),
  ).toBe(parts);
  expect(partsFor({ ...item, params: { seats: 0 } })).toEqual(parts);
  expect(partsFor({ ...item, params: { seats: 5 } }).length).toBeGreaterThan(parts.length);
  expect(partsFor({ ...item, categoryId: 'unlisted' })).toHaveLength(1);
  expect(buildFurnitureBatches({ a: { ...item, hidden: true } })).toHaveLength(0);
});
it('mirrors the chaise around local X before rotation and preserves material slots', () => {
  const corner = {
    ...item,
    categoryId: 'sofa-corner',
    rotationDeg: 90,
    materials: { legs: 'metal-black' },
  };
  const run = (mirrored: boolean) => buildFurnitureBatches({ a: { ...corner, mirrored } });
  expect(run(false).some((b) => b.material === 'metal-black')).toBe(true);
  const zs = (mirror: boolean) =>
    run(mirror).flatMap((b) => b.instances.map((i) => i.matrix.elements[14]));
  expect(zs(false).some((z) => z > 0)).toBe(true);
  zs(true).forEach((z, i) => expect(z).toBeCloseTo(-zs(false)[i]!));
});
