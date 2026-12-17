import { Matrix4, Quaternion, Vector3 } from 'three';
import type { InstancedMesh, Object3D } from 'three';
import { mmToMeters, type Furniture } from '@/domain';
import { mapFurniture, type FurnitureBox } from './scene';

// Unit-local composition: the complete assembly fits in one [-.5, .5] box.
// [x,y,z,width,height,depth] expressed as fractions of the actual dimensions.
type Part = [number, number, number, number, number, number];
const legs: Part[] = [-0.4, 0.4].flatMap((x) =>
  [-0.4, 0.4].map((z): Part => [x, -0.06, z, 0.085, 0.88, 0.085]),
);
const parts: Record<FurnitureBox['kind'], Part[]> = {
  sofa: [
    [0, -0.26, 0, 1, 0.48, 1],
    [0, 0.24, -0.39, 1, 0.52, 0.22],
    [-0.45, 0.105, 0.11, 0.1, 0.25, 0.78],
    [0.45, 0.105, 0.11, 0.1, 0.25, 0.78],
    [-0.2, 0.03, 0.11, 0.39, 0.1, 0.78],
    [0.2, 0.03, 0.11, 0.39, 0.1, 0.78],
  ],
  table: [...legs, [0, 0.44, 0, 1, 0.12, 1]],
  chair: [
    ...legs.map(([x, , z, w, , d]): Part => [x, -0.3, z, w, 0.4, d]),
    [0, -0.04, 0, 1, 0.12, 1],
    [0, 0.26, -0.44, 1, 0.48, 0.12],
  ],
  wardrobe: [
    [-0.251, 0, 0, 0.498, 1, 1],
    [0.251, 0, 0, 0.498, 1, 1],
  ],
  bed: [
    [0, -0.23, 0, 1, 0.54, 1],
    [0, 0.27, -0.46, 1, 0.46, 0.08],
    [-0.24, 0.13, -0.28, 0.42, 0.18, 0.2],
    [0.24, 0.13, -0.28, 0.42, 0.18, 0.2],
    [0, 0.1, 0.18, 0.98, 0.12, 0.64],
  ],
  custom: [[0, 0, 0, 1, 1, 1]],
};

type Instance = { id: string; matrix: Matrix4; castShadow: boolean };
type MaterialKey = FurnitureBox['kind'] | 'selected';
export type Batch = { material: MaterialKey; castShadow: boolean; instances: Instance[] };

const transforms = new WeakMap<Furniture, { kind: FurnitureBox['kind']; instances: Instance[] }>();
const meshInstances = new WeakMap<Object3D, readonly Instance[]>();
const upright = new Vector3(0, 1, 0);
const minimumCasterSize = mmToMeters(30);

function furnitureInstances(item: Furniture) {
  const previous = transforms.get(item);
  if (previous) return previous;
  const { position, size, yaw, kind } = mapFurniture(item);
  const origin = new Vector3(...position);
  const scale = new Vector3(...size);
  const rotation = new Quaternion().setFromAxisAngle(upright, yaw);
  const instances = parts[kind].map(([x, y, z, w, h, d]) => {
    const center = new Vector3(x, y, z).multiply(scale).applyQuaternion(rotation).add(origin);
    const dimensions = new Vector3(w, h, d).multiply(scale);
    return {
      id: item.id,
      matrix: new Matrix4().compose(center, rotation, dimensions),
      castShadow: Math.min(dimensions.x, dimensions.y, dimensions.z) >= minimumCasterSize,
    };
  });
  const result = { kind, instances };
  transforms.set(item, result);
  return result;
}

export function buildFurnitureBatches(furniture: Record<string, Furniture>, selected?: string) {
  const batches = new Map<string, Batch>();
  for (const item of Object.values(furniture)) {
    const { kind, instances } = furnitureInstances(item);
    const material = item.id === selected ? 'selected' : kind;
    for (const instance of instances) {
      const { castShadow } = instance;
      const key = material + ':' + castShadow;
      const batch = batches.get(key) ?? { material, castShadow, instances: [] };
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
