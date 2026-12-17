import { memo, useEffect, useLayoutEffect, useMemo } from 'react';
import { extend, useThree } from '@react-three/fiber';
import {
  BoxGeometry,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  Vector2,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DEFAULT_WALL_HEIGHT_MM, documentBounds } from '@/geometry';
import { getDocument, useDocumentStore, useTransientStore } from '@/state';
import { fitCamera, type Preset } from './model/camera';
import { mapFloor, mapFurniture, mapWall, type FurnitureBox } from './model/scene';
import { disposeAll, fabric, isClick, palette } from './model/resources';

extend({ Mesh, Group, DirectionalLight, HemisphereLight, GridHelper });

function createAssets() {
  const cube = new BoxGeometry();
  const finish = (color: string) => new MeshStandardMaterial({ color, roughness: 0.85 });
  const materials = {
    floor: finish(palette.floor),
    wall: new MeshStandardMaterial({
      color: palette.wall,
      opacity: 0.53,
      transparent: true,
      depthWrite: false,
    }),
    selected: new MeshStandardMaterial({ color: palette.selected, emissive: palette.glow }),
    bed: finish(fabric.bed),
    sofa: finish(fabric.sofa),
    table: finish(fabric.table),
    chair: finish(fabric.chair),
    wardrobe: finish(fabric.wardrobe),
    custom: finish(fabric.custom),
  };
  return { cube, materials, dispose: () => disposeAll([cube, ...Object.values(materials)]) };
}
type Entity = { id: string; assets: ReturnType<typeof createAssets> };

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

const FurnitureMesh = memo(function FurnitureMesh({ assets, id }: Entity) {
  const item = useDocumentStore((s) => s.doc.furniture[id]);
  const selected = useTransientStore((s) => s.selection[0] === id);
  if (!item) return null;
  const box = mapFurniture(item);
  const material = selected ? assets.materials.selected : assets.materials[box.kind];
  return (
    <group dispose={null} position={box.position} rotation={[0, box.yaw, 0]} scale={box.size}>
      {parts[box.kind].map(([x, y, z, w, h, d], i) => (
        <mesh
          key={i}
          name={id}
          position={[x, y, z]}
          scale={[w, h, d]}
          geometry={assets.cube}
          material={material}
        />
      ))}
    </group>
  );
});

const WallMesh = memo(function WallMesh({ assets, id }: Entity) {
  const wall = useDocumentStore((s) => s.doc.walls[id]);
  if (!wall) return null;
  const box = mapWall(getDocument(), id);
  return (
    <mesh
      dispose={null}
      position={box.position}
      scale={box.size}
      rotation={[0, box.yaw, 0]}
      geometry={assets.cube}
      material={assets.materials.wall}
    />
  );
});

const FloorMesh = memo(function FloorMesh({ assets, id }: Entity) {
  const room = useDocumentStore((s) => s.doc.rooms[id]);
  if (!room) return null;
  const floor = mapFloor(getDocument(), id);
  const xs = floor.points.map((p) => p[0]),
    zs = floor.points.map((p) => p[1]);
  const x = Math.min(...xs),
    z = Math.min(...zs);
  const width = Math.max(...xs) - x,
    depth = Math.max(...zs) - z;
  return (
    <mesh
      dispose={null}
      position={[x + width / 2, -0.025, z + depth / 2]}
      scale={[width, 0.05, depth]}
      geometry={assets.cube}
      material={assets.materials.floor}
    />
  );
});

type View = { preset: Preset; revision: number };
function Camera({ view }: { view: View }) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const walls = useDocumentStore((s) => s.doc.walls);
  const epoch = useDocumentStore((s) => s.epoch);
  const origin = useDocumentStore(
    (s) => !Object.keys(s.doc.rooms).length && !Object.keys(s.doc.furniture).length,
  );
  useLayoutEffect(() => {
    const doc = getDocument();
    const { camera, gl, invalidate } = get();
    const height = Math.max(
      DEFAULT_WALL_HEIGHT_MM,
      ...Object.values(walls).map(
        (w) => w.heightMm ?? doc.levels[w.levelId]?.heightMm ?? DEFAULT_WALL_HEIGHT_MM,
      ),
      ...Object.values(doc.furniture).map((f) => f.heightMm),
    );
    const fit = fitCamera(documentBounds(doc), 45, size.width / size.height, view.preset, height);
    camera.position.set(...fit.position);
    camera.near = Math.max(0.001, fit.distance / 5000);
    camera.far = Math.max(200, fit.distance * 20);
    camera.updateProjectionMatrix();
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(...fit.target);
    controls.maxPolarAngle = Math.PI / 2 - 0.01;
    controls.minDistance = camera.near * 3;
    controls.maxDistance = camera.far / 2;
    controls.addEventListener('change', invalidateView);
    function invalidateView() {
      invalidate();
    }
    controls.update();
    camera.updateMatrixWorld();
    invalidate();
    return () => {
      controls.removeEventListener('change', invalidateView);
      controls.dispose();
    };
  }, [get, walls, view, size.width, size.height, epoch, origin]);

  useEffect(() => {
    const { camera, gl, scene, raycaster } = get();
    const canvas = gl.domElement;
    let start: [number, number] | null = null;
    function down(e: PointerEvent) {
      start = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null;
    }
    function move(e: PointerEvent) {
      if (start && !isClick(start, [e.clientX, e.clientY])) start = null;
    }
    function up(e: PointerEvent) {
      move(e);
      if (!start) return;
      start = null;
      const r = canvas.getBoundingClientRect();
      const pointer = new Vector2(
        (2 * (e.clientX - r.left)) / r.width - 1,
        1 - (2 * (e.clientY - r.top)) / r.height,
      );
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(scene.children, true).find((hit) => hit.object.name);
      const ui = useTransientStore.getState();
      if (hit) ui.select([hit.object.name]);
      else ui.clearSelection();
    }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    const target = window as Window & {
      __sceneStats?: () => { frame: number; geometries: number };
    };
    if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') {
      target.__sceneStats = () => ({
        frame: gl.info.render.frame,
        geometries: gl.info.memory.geometries,
      });
    }
    return () => {
      if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') delete target.__sceneStats;
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
    };
  }, [get]);
  return null;
}

export function Scene({ view }: { view: View }) {
  const assets = useMemo(() => createAssets(), []);
  const walls = useDocumentStore((s) => s.doc.walls);
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const furniture = useDocumentStore((s) => s.doc.furniture);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => () => assets.dispose(), [assets]);
  useLayoutEffect(() => {
    invalidate();
  }, [walls, rooms, furniture, invalidate]);
  return (
    <>
      <Camera view={view} />
      <hemisphereLight args={[palette.sky, palette.ground, 1.8]} />
      <directionalLight intensity={2.1} position={[-3, 8, 5]} />
      <gridHelper args={[20, 40, palette.grid, palette.grid]} position={[0, -0.06, 0]} />
      {Object.keys(rooms).map((id) => (
        <FloorMesh key={id} assets={assets} id={id} />
      ))}
      {Object.keys(walls).map((id) => (
        <WallMesh key={id} assets={assets} id={id} />
      ))}
      {Object.keys(furniture).map((id) => (
        <FurnitureMesh key={id} assets={assets} id={id} />
      ))}
    </>
  );
}
