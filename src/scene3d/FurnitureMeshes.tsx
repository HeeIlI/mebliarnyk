import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { DynamicDrawUsage, InstancedMesh } from 'three';
import type { BoxGeometry, MeshStandardMaterial } from 'three';
import type { ProjectDocument } from '@/domain';
import { useTransientStore } from '@/state';
import { buildFurnitureBatches, updateFurnitureBatch, type Batch } from './model/furnitureMeshes';

type Assets = {
  cube: BoxGeometry;
  materials: Record<Batch['material'], MeshStandardMaterial>;
};

function FurnitureBatch({ assets, batch }: { assets: Assets; batch: Batch }) {
  const { material, castShadow, instances } = batch;
  const capacity = 2 ** Math.ceil(Math.log2(instances.length));
  const finish = assets.materials[material];
  const mesh = useMemo(() => {
    const result = new InstancedMesh(assets.cube, finish, capacity);
    result.instanceMatrix.setUsage(DynamicDrawUsage);
    result.castShadow = castShadow;
    result.receiveShadow = true;
    return result;
  }, [assets.cube, finish, capacity, castShadow]);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => () => mesh.dispose(), [mesh]);
  useLayoutEffect(() => {
    updateFurnitureBatch(mesh, instances);
    invalidate();
  }, [mesh, instances, invalidate]);

  return <primitive object={mesh} />;
}

export function FurnitureMeshes({
  assets,
  furniture,
}: {
  assets: Assets;
  furniture: ProjectDocument['furniture'];
}) {
  const selected = useTransientStore((state) => state.selection[0]);
  const batches = useMemo(() => buildFurnitureBatches(furniture, selected), [furniture, selected]);
  return batches.map((batch) => (
    <FurnitureBatch key={batch.material + ':' + batch.castShadow} assets={assets} batch={batch} />
  ));
}
