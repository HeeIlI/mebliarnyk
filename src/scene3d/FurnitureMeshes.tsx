import { useLayoutEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { DynamicDrawUsage, InstancedMesh } from 'three';
import type { BoxGeometry, MeshStandardMaterial } from 'three';
import { geometryFor } from './models/generators';
import type { ProjectDocument } from '@/domain';
import { useTransientStore } from '@/state';
import { buildFurnitureBatches, updateFurnitureBatch, type Batch } from './model/furnitureMeshes';

type Assets = {
  cube: BoxGeometry;
  finish: (id: string) => MeshStandardMaterial;
};

function FurnitureBatch({ assets, batch }: { assets: Assets; batch: Batch }) {
  const { material, castShadow, instances } = batch;
  const capacity = 2 ** Math.ceil(Math.log2(instances.length));
  const finish = assets.finish(material);
  const [geometry] = useState(() =>
    batch.part.shape === 0 ? assets.cube : geometryFor(batch.part),
  );
  useLayoutEffect(
    () => () => {
      if (geometry !== assets.cube) geometry.dispose();
    },
    [geometry, assets.cube],
  );
  const mesh = useMemo(() => {
    const result = new InstancedMesh(geometry, finish, capacity);
    result.instanceMatrix.setUsage(DynamicDrawUsage);
    result.castShadow = castShadow;
    result.receiveShadow = true;
    return result;
  }, [geometry, finish, capacity, castShadow]);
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
  const selected = useTransientStore((state) => state.selection);
  const batches = useMemo(() => buildFurnitureBatches(furniture, selected), [furniture, selected]);
  return batches.map((batch) => <FurnitureBatch key={batch.key} assets={assets} batch={batch} />);
}
