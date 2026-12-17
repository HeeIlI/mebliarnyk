import { memo, useEffect, useLayoutEffect, useMemo } from 'react';
import { extend, useThree } from '@react-three/fiber';
import { BoxGeometry, GridHelper, Mesh, MeshStandardMaterial, Vector2 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { metersToMm, type ProjectDocument } from '@/domain';
import { DEFAULT_WALL_HEIGHT_MM, documentBounds } from '@/geometry';
import { getDocument, useDocumentStore, useTransientStore } from '@/state';
import { FurnitureMeshes } from './FurnitureMeshes';
import { Lighting } from './Lighting';
import { WallMeshes } from './WallMeshes';
import { furnitureHitId } from './model/furnitureMeshes';
import type { RenderQuality } from './model/lighting';
import { configureShadowFilter } from './model/lighting';
import type { WallDisplay } from './model/wallDisplay';
import { fitCamera, type Preset } from './model/camera';
import { mapFloor, mapFurniture, mapWall } from './model/scene';
import { sceneLevelDocument, sceneLevelId } from './model/sceneLevel';
import { disposeAll, fabric, isClick, palette } from './model/resources';

extend({ Mesh, GridHelper });

function createAssets() {
  const cube = new BoxGeometry();
  const finish = (color: string, emissive = '#000000') =>
    configureShadowFilter(new MeshStandardMaterial({ color, roughness: 0.85, emissive }));
  const materials = {
    floor: finish(palette.floor),
    wall: finish(palette.wall),
    selected: finish(palette.selected, palette.glow),
    bed: finish(fabric.bed),
    sofa: finish(fabric.sofa),
    table: finish(fabric.table),
    chair: finish(fabric.chair),
    wardrobe: finish(fabric.wardrobe),
    custom: finish(fabric.custom),
  };
  return {
    cube,
    materials,
    dispose: () => disposeAll([cube, ...Object.values(materials)]),
  };
}
type Entity = { id: string; assets: ReturnType<typeof createAssets> };

const FloorMesh = memo(function FloorMesh({ assets, id }: Entity) {
  const room = useDocumentStore((s) => s.doc.rooms[id]);
  const nodes = useDocumentStore((s) => s.doc.nodes);
  if (!room) return null;
  const floor = mapFloor({ ...getDocument(), nodes }, id);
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
      receiveShadow
      geometry={assets.cube}
      material={assets.materials.floor}
    />
  );
});

type View = { preset: Preset; revision: number };
function sceneHeight(doc: ProjectDocument) {
  return Math.max(
    DEFAULT_WALL_HEIGHT_MM,
    ...Object.keys(doc.walls).map((id) => metersToMm(mapWall(doc, id).size[1])),
    ...Object.values(doc.furniture).map((item) => {
      const box = mapFurniture(item);
      return metersToMm(box.position[1] + box.size[1] / 2);
    }),
  );
}

function Camera({ view, quality }: { view: View; quality: RenderQuality }) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const walls = useDocumentStore((s) => s.doc.walls);
  const epoch = useDocumentStore((s) => s.epoch);
  const levelId = useTransientStore(sceneLevelId);
  const origin = useDocumentStore(
    (s) => !Object.keys(s.doc.rooms).length && !Object.keys(s.doc.furniture).length,
  );
  useLayoutEffect(() => {
    const doc = sceneLevelDocument({ ...getDocument(), walls }, levelId);
    const { camera, gl, invalidate } = get();
    const height = sceneHeight(doc);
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
    if (quality === 'draft') {
      controls.addEventListener('start', reduceResolution);
      controls.addEventListener('end', restoreResolution);
    }
    function invalidateView() {
      invalidate();
    }
    function reduceResolution() {
      gl.setPixelRatio(get().viewport.dpr * 0.6);
    }
    function restoreResolution() {
      const { dpr } = get().viewport;
      if (gl.getPixelRatio() !== dpr) {
        gl.setPixelRatio(dpr);
        invalidate();
      }
    }
    controls.update();
    camera.updateMatrixWorld();
    invalidate();
    return () => {
      controls.removeEventListener('change', invalidateView);
      controls.removeEventListener('start', reduceResolution);
      controls.removeEventListener('end', restoreResolution);
      restoreResolution();
      controls.dispose();
    };
  }, [get, walls, view, quality, size.width, size.height, epoch, origin, levelId]);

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
      const hit = raycaster
        .intersectObjects(scene.children, true)
        .find((hit) => hit.object.userData.wall || furnitureHitId(hit));
      const id = hit && furnitureHitId(hit);
      const ui = useTransientStore.getState();
      if (id) ui.select([id]);
      else ui.clearSelection();
    }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    const target = window as Window & {
      __sceneStats?: () => { frame: number; geometries: number; triangles: number };
    };
    if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') {
      target.__sceneStats = () => ({
        frame: gl.info.render.frame,
        geometries: gl.info.memory.geometries,
        triangles: gl.info.render.triangles,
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

const emptyBounds = { minX: -2500, minY: -2500, maxX: 2500, maxY: 2500 };

export function Scene({
  view,
  wallDisplay,
  renderQuality,
}: {
  view: View;
  wallDisplay: WallDisplay;
  renderQuality: RenderQuality;
}) {
  const assets = useMemo(() => createAssets(), []);
  const walls = useDocumentStore((s) => s.doc.walls);
  const nodes = useDocumentStore((s) => s.doc.nodes);
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const furniture = useDocumentStore((s) => s.doc.furniture);
  const levelId = useTransientStore(sceneLevelId);
  const doc = useMemo(
    () => sceneLevelDocument({ ...getDocument(), walls, nodes, rooms, furniture }, levelId),
    [walls, nodes, rooms, furniture, levelId],
  );
  const bounds = useMemo(() => documentBounds(doc) ?? emptyBounds, [doc]);
  const height = useMemo(() => sceneHeight(doc), [doc]);
  const get = useThree((state) => state.get);
  useEffect(() => () => assets.dispose(), [assets]);
  useLayoutEffect(() => {
    const { gl, invalidate } = get();
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [doc, wallDisplay, get]);
  return (
    <>
      <Camera view={view} quality={renderQuality} />
      <Lighting bounds={bounds} heightMm={height} quality={renderQuality} />
      <gridHelper args={[20, 40, palette.grid, palette.grid]} position={[0, -0.06, 0]} />
      {Object.keys(doc.rooms).map((id) => (
        <FloorMesh key={id} assets={assets} id={id} />
      ))}
      <WallMeshes assets={assets} mode={wallDisplay} document={doc} />
      <FurnitureMeshes assets={assets} furniture={doc.furniture} />
    </>
  );
}
