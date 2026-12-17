import { BoxGeometry, InstancedMesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { buildFurnitureBatches, furnitureHitId, updateFurnitureBatch } from './furnitureMeshes';

const chair = {
  id: 'chair',
  kind: 'chair' as const,
  categoryId: 'chair',
  levelId: 'level-1',
  elevationMm: 0,
  mount: 'floor' as const,
  name: 'Chair',
  position: { x: 3000, y: 1000 },
  rotationDeg: 90,
  widthMm: 330,
  depthMm: 500,
  heightMm: 900,
};

it('batches fine parts without casting shadows and preserves transforms across selection', () => {
  const normal = buildFurnitureBatches({ chair });
  const selected = buildFurnitureBatches({ chair }, chair.id);
  expect(
    normal.map(({ material, castShadow, instances }) => [material, castShadow, instances.length]),
  ).toEqual([
    ['chair', false, 4],
    ['chair', true, 2],
  ]);
  expect(selected.map(({ material }) => material)).toEqual(['selected', 'selected']);
  expect(selected[0]?.instances[0]).toBe(normal[0]?.instances[0]);
});

it('resolves rotated furniture hits and drops removed instances from picking', () => {
  const spare = { ...chair, id: 'spare', position: { x: 6000, y: 1000 } };
  const batch = buildFurnitureBatches({ chair, spare }).find(({ castShadow }) => castShadow);
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 8);
  const ray = new Raycaster(new Vector3(6, 2, 1), new Vector3(0, -1, 0));
  updateFurnitureBatch(mesh, batch?.instances ?? []);
  expect(ray.intersectObject(mesh).map(furnitureHitId)).toContain('spare');
  const remaining = buildFurnitureBatches({ chair }).find(({ castShadow }) => castShadow);
  updateFurnitureBatch(mesh, remaining?.instances ?? []);
  expect(mesh.count).toBe(2);
  expect(ray.intersectObject(mesh)).toHaveLength(0);
  ray.ray.origin.x = 3;
  expect(ray.intersectObject(mesh).map(furnitureHitId)).toContain('chair');
  mesh.dispose();
  mesh.geometry.dispose();
  mesh.material.dispose();
});

it('keeps 2,000 items batched and reuses all neighbouring instances after a parameter change', () => {
  const many = Object.fromEntries(
    Array.from({ length: 2000 }, (_, index) => {
      const id = 'chair-' + index;
      return [id, { ...chair, id, position: { x: index * 400, y: 0 } }] as const;
    }),
  );
  const before = buildFurnitureBatches(many);
  expect(before).toHaveLength(2);
  const old = before.flatMap((batch) => batch.instances);
  expect(old).toHaveLength(12000);
  const changed = { ...chair, id: 'chair-0', params: { 'seat-height-mm': 480 } };
  const after = buildFurnitureBatches({ ...many, 'chair-0': changed }).flatMap(
    (batch) => batch.instances,
  );
  expect(after).toHaveLength(old.length);
  const retained = new Set(old);
  expect(after.filter((part) => retained.has(part))).toHaveLength(1999 * 6);
});
