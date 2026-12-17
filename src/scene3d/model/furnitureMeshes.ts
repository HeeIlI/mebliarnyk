import { Matrix4, Quaternion, Vector3 } from 'three';
import type { InstancedMesh, Object3D } from 'three';
import { getParametricGenerator, mmToMeters as m, type Furniture } from '@/domain';
import { mapFurniture } from './scene';
import { partsFor, shapeKey } from '../models/generators';
import type { Part } from '../models/parts';

type Instance = { id: string; matrix: Matrix4; castShadow: boolean; part: Part; material: string };
export type Batch = {
  key: string;
  part: Part;
  material: string;
  castShadow: boolean;
  instances: Instance[];
};
const transforms = new WeakMap<Furniture, Instance[]>();
const meshInstances = new WeakMap<Object3D, readonly Instance[]>();
const upright = new Vector3(0, 1, 0);

export function furnitureInstances(item: Furniture) {
  const cached = transforms.get(item);
  if (cached) return cached;
  const { position, yaw, kind } = mapFurniture(item);
  const origin = new Vector3(position[0], m(item.elevationMm), position[2]);
  const rotation = new Quaternion().setFromAxisAngle(upright, yaw);
  const slots = getParametricGenerator(item.categoryId)?.materialSlots;
  const instances = partsFor(item).map((part) => {
    const [x, y, z] = part.center;
    const center = new Vector3(m(item.mirrored ? -x : x), m(y), m(z))
      .applyQuaternion(rotation)
      .add(origin);
    const scale = new Vector3(...part.size.map(m));
    const fallback =
      slots && Object.entries(slots).find(([id]) => id === part.slot)?.[1].defaultMaterialId;
    const base =
      kind === 'chair' || (kind === 'sofa' && part.slot === 'upholstery') ? kind : fallback;
    return {
      id: item.id,
      part,
      matrix: new Matrix4().compose(center, rotation, scale),
      castShadow: Math.min(...part.size) >= 30,
      material: item.materials?.[part.slot] ?? part.finish ?? base ?? kind,
    };
  });
  transforms.set(item, instances);
  return instances;
}

export function buildFurnitureBatches(
  furniture: Record<string, Furniture>,
  selected?: string | readonly string[],
) {
  const batches = new Map<string, Batch>();
  const selection = new Set(typeof selected === 'string' ? [selected] : selected);
  for (const item of Object.values(furniture)) {
    if (item.hidden) continue;
    for (const instance of furnitureInstances(item)) {
      const { castShadow, part } = instance;
      const material = selection.has(item.id) ? 'selected' : instance.material;
      const key = shapeKey(part) + ':' + material + ':' + castShadow;
      const batch = batches.get(key) ?? { key, part, material, castShadow, instances: [] };
      batch.instances.push(instance);
      batches.set(key, batch);
    }
  }
  return [...batches.values()];
}
export function updateFurnitureBatch(mesh: InstancedMesh, instances: readonly Instance[]) {
  const previous = meshInstances.get(mesh);
  let changed = mesh.count !== instances.length;
  mesh.count = instances.length;
  for (const [index, instance] of instances.entries()) {
    if (instance === previous?.[index]) continue;
    mesh.setMatrixAt(index, instance.matrix);
    mesh.instanceMatrix.addUpdateRange(index * 16, 16);
    changed = true;
  }
  meshInstances.set(mesh, instances);
  if (changed) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }
}

export function furnitureHitId(hit: { object: Object3D; instanceId?: number }) {
  return hit.instanceId === undefined
    ? undefined
    : meshInstances.get(hit.object)?.[hit.instanceId]?.id;
}
