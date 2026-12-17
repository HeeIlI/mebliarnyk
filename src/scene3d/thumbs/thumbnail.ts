import {
  AgXToneMapping,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
  Color,
} from 'three';
import { z } from 'zod';
import { Furniture, mmToMeters, type ParametricGeneratorId } from '@/domain';
import { furnitureInstances } from '../model/furnitureMeshes';
import { geometryFor } from '../models/generators';
import { createAssets } from '../model/assets';
import { modelFit, acquireModel, resolveModel } from '../models/gltf';
import { mapFurniture } from '../model/scene';

const samples: Partial<Record<ParametricGeneratorId, [number, number, number]>> = {
  sofa: [2200, 900, 870],
  'sofa-corner': [2650, 1650, 860],
  armchair: [820, 850, 920],
  pouf: [520, 520, 420],
  bed: [1700, 2100, 1040],
  'kids-bed': [900, 1650, 800],
  'bunk-bed': [1020, 2100, 1700],
  crib: [760, 1300, 960],
  nightstand: [540, 440, 560],
  dresser: [1120, 540, 870],
  wardrobe: [1500, 610, 2200],
  'wardrobe-sliding': [2400, 630, 2200],
  shelf: [940, 300, 1180],
  bookcase: [840, 320, 1850],
  'tv-stand': [1700, 430, 495],
  sideboard: [1440, 480, 940],
  desk: [1470, 740, 760],
  'office-chair': [620, 660, 1100],
  'dining-table': [1720, 870, 770],
  table: [1250, 800, 750],
  'coffee-table': [1060, 590, 440],
  chair: [460, 510, 880],
  'bar-stool': [430, 430, 950],
  'kitchen-tall': [610, 600, 2050],
  'kitchen-wall': [790, 360, 730],
  'kitchen-island': [1640, 960, 960],
  fridge: [740, 720, 1930],
  bathtub: [810, 1700, 650],
  shower: [900, 900, 2130],
  radiator: [1200, 110, 700],
  rug: [1650, 2350, 22],
  curtain: [1900, 110, 2450],
  mirror: [600, 45, 950],
  'wall-art': [740, 45, 1030],
  plant: [660, 650, 1150],
  'lamp-floor': [440, 440, 1650],
  'lamp-track': [1200, 150, 260],
  'lamp-spot': [160, 160, 200],
  'lamp-pendant': [450, 450, 820],
  'lamp-chandelier': [810, 360, 680],
};
const preview = z
  .object(
    Furniture.pick({
      categoryId: true,
      widthMm: true,
      heightMm: true,
      depthMm: true,
      params: true,
      materials: true,
      modelId: true,
      mirrored: true,
    }).partial().shape,
  )
  .required({ categoryId: true });
const gl = new WebGLRenderer({ antialias: true });
gl.setSize(256, 256);
gl.toneMapping = AgXToneMapping;
gl.shadowMap.enabled = true;
const scene = new Scene();
scene.background = new Color('#f4f3ef');
const camera = new PerspectiveCamera(30, 1, 0.01, 150);
const sun = new DirectionalLight('#fff4e0', 2.7);
sun.position.set(-3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(1024);
sun.shadow.normalBias = 0.004;
const ground = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ opacity: 0.18 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(sun, ground, new HemisphereLight('#fffaff', '#eee1d6', 1.65));
const assets = createAssets();
export async function thumbnail(input: unknown) {
  const data = preview.parse(input);
  const id = data.categoryId as ParametricGeneratorId;
  const [widthMm, depthMm, heightMm] = samples[id] ?? [650, 620, 860];
  const item = Furniture.parse({
    id: 'preview',
    name: 'Зразок',
    levelId: 'preview',
    mount: 'floor',
    position: { x: 0, y: 0 },
    rotationDeg: 0,
    elevationMm: 0,
    widthMm,
    depthMm,
    heightMm,
    ...data,
  });
  const url = item.modelId && resolveModel(item.modelId);
  const handle = url ? acquireModel(url) : undefined;
  const meshes: Mesh[] = [];
  try {
    if (handle) {
      const { scene: source, size } = await handle.pending;
      const scale = modelFit(size, mapFurniture(item).size).scale;
      source.scale.set(...scale);
      scene.add(source);
    } else {
      for (const instance of furnitureInstances(item)) {
        const mesh = new Mesh(geometryFor(instance.part), assets.finish(instance.material));
        mesh.applyMatrix4(instance.matrix);
        mesh.castShadow = instance.castShadow;
        mesh.receiveShadow = true;
        scene.add(mesh);
        meshes.push(mesh);
      }
      await assets.prepare(8, (msg) => {
        throw Error(msg);
      });
    }
    const height = mmToMeters(item.heightMm);
    const span = Math.hypot(mmToMeters(item.widthMm), height, mmToMeters(item.depthMm));
    camera.position
      .set(0.58, 0.43, 0.82)
      .normalize()
      .multiplyScalar(span * 2.01);
    camera.position.y += height / 2;
    camera.lookAt(0, height / 2, 0);
    gl.render(scene, camera);
    return gl.domElement.toDataURL('image/webp', 0.91);
  } finally {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    if (handle) {
      handle.release();
      await handle.pending.then(
        ({ scene: s }) => scene.remove(s),
        () => undefined,
      );
    }
  }
}
if (import.meta.env.DEV) Object.assign(window, { thumbnail });
window.addEventListener(
  'pagehide',
  () => {
    assets.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
    sun.dispose();
    gl.dispose();
  },
  { once: true },
);
