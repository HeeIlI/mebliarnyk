import type { RootState } from '@react-three/fiber';
import { DirectionalLight, Mesh, Material, SpotLight, Vector3 } from 'three';
import { getDocument, useTransientStore } from '@/state';
import { ready } from './model/ready';
import { renderStill } from './renderStill';

export function attachReview(get: () => RootState) {
  const { gl, camera, scene } = get();
  const canvas = gl.domElement;
  const target = window as Window & {
    __sceneReview?: {
      render: typeof renderStill;
      view: (mode: 'inside' | 'all' | 'ghost-below') => void;
      project: (point: [number, number, number]) => { x: number; y: number };
      inspect: () => unknown;
    };
    __sceneStats?: () => { frame: number; geometries: number; triangles: number };
  };
  target.__sceneReview = {
    render: renderStill,
    view: (mode) => {
      if (mode === 'all') useTransientStore.getState().setLevelDisplay('all');
      else if (mode === 'ghost-below') {
        const top = Object.values(getDocument().levels).sort((a, b) => b.order - a.order)[0];
        if (top) useTransientStore.getState().setActiveLevelId(top.id);
        useTransientStore.getState().setLevelDisplay(mode);
      } else {
        camera.position.set(2.5, 1.6, 2.7);
        camera.lookAt(2.5, 2, 0);
        camera.updateMatrixWorld();
        get().invalidate();
      }
    },
    project: (point) => {
      const v = new Vector3(...point).project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) * r.width) / 2, y: r.top + ((1 - v.y) * r.height) / 2 };
    },
    inspect: () => {
      const hinges: number[] = [];
      const doorAngles: number[] = [];
      let ghosts = 0,
        ghostShadows = 0,
        ceilings = 0,
        levels = 0,
        shadowMaps = 0;
      scene.traverseVisible((node) => {
        if (node.userData.ghost)
          node.traverseVisible((child) => {
            if (
              child instanceof Mesh &&
              child.material instanceof Material &&
              child.material.transparent
            )
              ghosts++;
            if (child.castShadow || child.receiveShadow) ghostShadows++;
          });
        if (node.name.startsWith('hinge:')) {
          hinges.push(node.position.x);
          doorAngles.push(node.rotation.y);
        }
        if (
          (node instanceof DirectionalLight || node instanceof SpotLight) &&
          node.castShadow &&
          node.shadow.map
        ) {
          shadowMaps++;
        }
        if (node.name === 'ceiling') ceilings++;
        if (node.name.startsWith('level:')) levels++;
      });
      return {
        ready: ready(scene),
        ghosts,
        ghostShadows,
        hinges,
        doorAngles,
        shadowMaps,
        ceilings,
        levels,
        selection: useTransientStore.getState().selection,
      };
    },
  };
  target.__sceneStats = () => ({
    frame: gl.info.render.frame,
    geometries: gl.info.memory.geometries,
    triangles: gl.info.render.triangles,
  });
  return () => {
    delete target.__sceneStats;
    delete target.__sceneReview;
  };
}
