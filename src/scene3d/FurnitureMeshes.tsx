import { useLayoutEffect, useMemo, useState, useCallback } from 'react';
import { useThree } from '@react-three/fiber';
import { DynamicDrawUsage, InstancedMesh } from 'three';
import type { Assets } from './model/assets';
import { ModelMesh } from './ModelMesh';
import { geometryFor } from './models/generators';
import type { ProjectDocument } from '@/domain';
import { useTransientStore } from '@/state';
import { buildFurnitureBatches, updateFurnitureBatch, type Batch } from './model/furnitureMeshes';

function FurnitureBatch({
  assets,
  batch,
  ghost,
}: {
  assets: Assets;
  batch: Batch;
  ghost: boolean;
}) {
  const { material, castShadow, instances } = batch;
  const capacity = 2 ** Math.ceil(Math.log2(instances.length));
  const finish = assets.finish(ghost ? 'ghost' : material);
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
    result.castShadow = !ghost && castShadow;
    result.receiveShadow = !ghost;
    return result;
  }, [geometry, finish, capacity, castShadow, ghost]);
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
  ghost,
}: {
  assets: Assets;
  furniture: ProjectDocument['furniture'];
  ghost: boolean;
}) {
  const selected = useTransientStore((state) => state.selection);
  const [loaded, setLoaded] = useState(() => new Map<string, string>());
  const ready = useCallback(
    (id: string, modelId: string, value: boolean) =>
      setLoaded((previous) => {
        if ((previous.get(id) === modelId) === value) return previous;
        const next = new Map(previous);
        if (value) next.set(id, modelId);
        else next.delete(id);
        return next;
      }),
    [],
  );
  const batches = useMemo(
    () =>
      buildFurnitureBatches(
        Object.fromEntries(
          Object.entries(furniture).filter(
            ([id, item]) => ghost || !item.modelId || loaded.get(id) !== item.modelId,
          ),
        ),
        selected,
      ),
    [furniture, selected, loaded, ghost],
  );
  return (
    <>
      {Object.values(furniture).map((item) =>
        !ghost && item.modelId && !item.hidden ? (
          <ModelMesh
            key={item.id + ':' + item.modelId}
            item={item}
            modelId={item.modelId}
            assets={assets}
            ready={ready}
          />
        ) : null,
      )}
      {batches.map((batch) => (
        <FurnitureBatch ghost={ghost} key={batch.key} assets={assets} batch={batch} />
      ))}
    </>
  );
}
