import type { RootState } from '@react-three/fiber';
import { Vector2, type Object3D } from 'three';
import { metersToMm, type Point } from '@/domain';
import { getDocument } from '@/state';
import { furnitureHitId } from './model/furnitureMeshes';

export type ScenePick = {
  id: string;
  type: 'furniture' | 'wall' | 'room' | 'opening';
  point: Point;
};

const pickers = new WeakMap<HTMLCanvasElement, (x: number, y: number) => ScenePick | undefined>();

function visible(object: Object3D): boolean {
  return object.visible && !object.userData.ghost && (!object.parent || visible(object.parent));
}

export function pickSceneAt(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  return pickers.get(canvas)?.(clientX, clientY);
}

export function bindScenePicker(get: () => RootState) {
  const { gl } = get();
  const canvas = gl.domElement;
  function pick(x: number, y: number): ScenePick | undefined {
    const { left, top, right, bottom, width, height } = canvas.getBoundingClientRect();
    if (x < left || x >= right || y < top || y >= bottom) return;
    const { camera, scene, raycaster } = get();
    camera.updateMatrixWorld();
    raycaster.setFromCamera(
      new Vector2((2 * (x - left)) / width - 1, 1 - (2 * (y - top)) / height),
      camera,
    );
    const doc = getDocument();
    for (const hit of raycaster.intersectObjects(scene.children, true)) {
      if (!visible(hit.object)) continue;
      const id: unknown = hit.object.userData.entityId ?? furnitureHitId(hit);
      if (typeof id !== 'string') continue;
      let type: ScenePick['type'];
      if (Object.hasOwn(doc.furniture, id) && !doc.furniture[id]?.hidden) type = 'furniture';
      else if (Object.hasOwn(doc.walls, id)) type = 'wall';
      else if (Object.hasOwn(doc.rooms, id)) type = 'room';
      else if (Object.hasOwn(doc.openings, id)) type = 'opening';
      else continue;
      return { id, type, point: { x: metersToMm(hit.point.x), y: metersToMm(hit.point.z) } };
    }
  }
  pickers.set(canvas, pick);
  return () => {
    if (pickers.get(canvas) === pick) pickers.delete(canvas);
  };
}
