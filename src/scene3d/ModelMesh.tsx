import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { track } from './model/ready';
import { Mesh } from 'three';
import { useThree } from '@react-three/fiber';
import { mmToMeters, type Furniture } from '@/domain';
import { useTransientStore } from '@/state';
import { acquireModel, modelFit, resolveModel } from './models/gltf';
import { mapFurniture } from './model/scene';
import type { Assets } from './model/assets';

export function ModelMesh({
  item,
  modelId,
  assets,
  ready,
}: {
  item: Furniture;
  modelId: string;
  assets: Assets;
  ready: (id: string, modelId: string, loaded: boolean) => void;
}) {
  const url = resolveModel(modelId);
  const selected = useTransientStore((s) => s.selection.includes(item.id));
  const [source, setSource] = useState<Awaited<ReturnType<typeof acquireModel>['pending']>>();
  const get = useThree((s) => s.get);
  useEffect(() => {
    const warn = () =>
      useTransientStore
        .getState()
        .notify('Не вдалося завантажити модель. Використано модель категорії.');
    if (!url) {
      warn();
      return;
    }
    const handle = acquireModel(url);
    track(get().scene, handle.pending);
    let active = true;
    void handle.pending.then(
      (value) => {
        if (active) {
          setSource(value);
          ready(item.id, modelId, true);
        }
      },
      () => {
        if (active) warn();
      },
    );
    return () => {
      active = false;
      handle.release();
      ready(item.id, modelId, false);
    };
  }, [url, item.id, modelId, ready, get]);
  const model = useMemo(() => {
    const clone = source?.scene.clone();
    clone?.traverse((node) => {
      if (node instanceof Mesh) {
        node.castShadow = node.receiveShadow = true;
        node.userData.entityId = item.id;
        if (selected) node.material = assets.finish('selected');
        else if (item.materials?.body) node.material = assets.finish(item.materials.body);
      }
    });
    return clone;
  }, [source, item.id, assets, selected, item.materials]);
  useLayoutEffect(() => {
    get().gl.shadowMap.needsUpdate = true;
    get().invalidate();
  }, [model, get]);
  if (!model || !source) return null;
  const { position, size, yaw } = mapFurniture(item);
  const { scale } = modelFit(source.size, size);
  if (item.mirrored) scale[0] *= -1;
  return (
    <group
      dispose={null}
      position={[position[0], mmToMeters(item.elevationMm), position[2]]}
      rotation={[0, yaw, 0]}
      scale={scale}
    >
      <primitive object={model} />
    </group>
  );
}
