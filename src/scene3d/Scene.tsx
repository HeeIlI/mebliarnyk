import type { MaterialLoader } from './model/catalogMaterials';
import { useRef, useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { extend, useFrame, useThree } from '@react-three/fiber';
import { GridHelper, Mesh, Vector2, type Group, type Object3D } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { metersToMm, mmToMeters as m, type ProjectDocument } from '@/domain';
import { DEFAULT_WALL_HEIGHT_MM, documentBounds } from '@/geometry';
import { getDocument, useDocumentStore, useTransientStore } from '@/state';
import { FurnitureMeshes } from './FurnitureMeshes';
import { Lighting } from './Lighting';
import { WallMeshes } from './WallMeshes';
import { furnitureHitId } from './model/furnitureMeshes';
import type { RenderQuality } from './model/lighting';
import { createAssets } from './model/assets';
import type { WallDisplay } from './model/wallDisplay';
import { fitCamera, type Preset } from './model/camera';
import { mapFurniture, mapWall } from './model/scene';
import { sceneLevelDocument, sceneLevelId } from './model/sceneLevel';
import { isClick, palette } from './model/resources';

import { Surfaces } from './Surfaces';
import { visibleLevels } from './model/levels';
import { track } from './model/ready';
import { Fixtures } from './Fixtures';
import { attachReview } from './review';
import { bindRenderer, type CaptureSettings } from './renderStill';
extend({ Mesh, GridHelper });
function visible(node: Object3D): boolean {
  return node.visible && !node.userData.ghost && (!node.parent || visible(node.parent));
}
function Upper({ hideBelow, children }: { hideBelow: number; children: React.ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(({ camera, gl }) => {
    const show = camera.position.y >= hideBelow;
    if (group.current && group.current.visible !== show) {
      group.current.visible = show;
      gl.shadowMap.needsUpdate = true;
    }
  });
  return <group ref={group}>{children}</group>;
}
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
  const levels = useDocumentStore((s) => s.doc.levels);
  const epoch = useDocumentStore((s) => s.epoch);
  const levelId = useTransientStore(sceneLevelId);
  const all = useTransientStore((s) => s.levelDisplay === 'all');
  const origin = useDocumentStore(
    (s) => !Object.keys(s.doc.rooms).length && !Object.keys(s.doc.furniture).length,
  );
  useLayoutEffect(() => {
    const doc = sceneLevelDocument({ ...getDocument(), walls }, all ? null : levelId);
    const { camera, gl, invalidate } = get();
    const bottom = Math.min(...Object.values(levels).map((l) => l.elevationMm));
    const height = all
      ? Math.max(...Object.values(levels).map((l) => l.elevationMm + l.heightMm)) - bottom
      : sceneHeight(doc);
    const fit = fitCamera(documentBounds(doc), 45, size.width / size.height, view.preset, height);
    const offset = m(all ? bottom : (levels[levelId ?? '']?.elevationMm ?? 0));
    fit.position[1] += offset;
    fit.target[1] += offset;
    camera.position.set(...fit.position);
    camera.near = Math.max(0.001, fit.distance / 150);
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
  }, [get, walls, view, quality, size.width, size.height, epoch, origin, levelId, levels, all]);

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
        .find(
          (hit) => visible(hit.object) && (hit.object.userData.entityId || furnitureHitId(hit)),
        );
      const id: unknown = hit && (hit.object.userData.entityId ?? furnitureHitId(hit));
      const ui = useTransientStore.getState();
      if (typeof id === 'string') ui.select([id]);
      else ui.clearSelection();
    }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    const detach =
      import.meta.env.DEV || import.meta.env.VITE_E2E === '1' ? attachReview(get) : undefined;
    return () => {
      detach?.();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
    };
  }, [get]);
  return null;
}

const emptyBounds = { minX: -2500, minY: -2500, maxX: 2500, maxY: 2500 };

export function Scene({
  loadMaterials,
  view,
  wallDisplay,
  renderQuality,
  doorsOpen,
  lightPreset,
}: {
  loadMaterials?: MaterialLoader;
  view: View;
  wallDisplay: WallDisplay;
  renderQuality: RenderQuality;
  doorsOpen: boolean;
  lightPreset: 'day' | 'evening';
}) {
  const [capture, configure] = useState<CaptureSettings | null>(null);
  const quality = capture?.quality ?? renderQuality;
  const evening = (capture?.preset ?? lightPreset) === 'evening';
  const assets = useMemo(() => createAssets(undefined, loadMaterials), [loadMaterials]);
  useFrame(({ gl, scene, invalidate }) => {
    const pending = assets.prepare(
      gl.capabilities.getMaxAnisotropy(),
      useTransientStore.getState().notify,
    );
    if (pending) {
      track(scene, pending);
      void pending.then(() => {
        invalidate();
      });
    }
  });
  const walls = useDocumentStore((s) => s.doc.walls);
  const nodes = useDocumentStore((s) => s.doc.nodes);
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const furniture = useDocumentStore((s) => s.doc.furniture);
  const levelId = useTransientStore(sceneLevelId);
  const levels = useDocumentStore((s) => s.doc.levels);
  const openings = useDocumentStore((s) => s.doc.openings);
  const ceilingZones = useDocumentStore((s) => s.doc.ceilingZones);
  const display = useTransientStore((s) => s.levelDisplay);
  const full = useMemo(
    () => ({ ...getDocument(), walls, nodes, rooms, furniture, levels, openings, ceilingZones }),
    [walls, nodes, rooms, furniture, levels, openings, ceilingZones],
  );
  const doc = useMemo(() => sceneLevelDocument(full, levelId), [full, levelId]);
  const shown = useMemo(() => visibleLevels(full, levelId, display), [full, levelId, display]);
  const active = levels[levelId ?? ''];
  const elevation = m(active?.elevationMm ?? 0);
  const bounds = useMemo(
    () => documentBounds(display === 'all' ? full : doc) ?? emptyBounds,
    [display, full, doc],
  );
  const height = useMemo(() => sceneHeight(doc), [doc]);
  const get = useThree((s) => s.get);
  useEffect(() => bindRenderer({ ...get(), configure, lightPreset }), [get, lightPreset]);
  useLayoutEffect(() => {
    const { scene, invalidate } = get();
    scene.userData.captureReady = false;
    if (!capture) return;
    const frame = requestAnimationFrame(() => {
      scene.userData.captureReady = capture;
      invalidate();
    });
    return () => cancelAnimationFrame(frame);
  }, [capture, get]);
  useEffect(() => () => assets.dispose(), [assets]);
  useLayoutEffect(() => {
    const { gl, invalidate } = get();
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [doc, wallDisplay, doorsOpen, display, get]);
  const high = quality === 'high';
  return (
    <>
      <Camera view={view} quality={renderQuality} />
      <Lighting
        bounds={bounds}
        heightMm={height}
        quality={quality}
        elevation={elevation}
        evening={evening}
      />
      {high && <Fixtures doc={doc} evening={evening} />}
      <gridHelper
        args={[20, 40, palette.grid, palette.grid]}
        position={[
          0,
          Math.min(...shown.map((s) => m(s.level.elevationMm - s.level.slabMm))) - 0.01,
          0,
        ]}
      />
      {shown.map(({ level, ghost, upper }) => {
        const floor = sceneLevelDocument(full, level.id);
        return (
          <Upper
            key={level.id}
            hideBelow={upper ? elevation + m(active?.heightMm ?? 0) : -Infinity}
          >
            <group
              userData={{ ghost }}
              name={'level:' + level.id}
              position={[0, m(level.elevationMm), 0]}
            >
              {Object.keys(floor.rooms).map((id) => (
                <Surfaces
                  key={id}
                  assets={assets}
                  doc={floor}
                  id={id}
                  preset={view.preset}
                  ghost={ghost}
                />
              ))}
              <WallMeshes
                ghost={ghost}
                assets={assets}
                mode={wallDisplay}
                document={floor}
                levelId={level.id}
                open={doorsOpen}
                high={high}
              />
              <FurnitureMeshes ghost={ghost} assets={assets} furniture={floor.furniture} />
            </group>
          </Upper>
        );
      })}
    </>
  );
}
