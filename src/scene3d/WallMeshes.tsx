import { viewPosition } from './renderStill';
import { useMemo, useRef, useLayoutEffect, memo } from 'react';
import { extend, useFrame } from '@react-three/fiber';
import { Group } from 'three';
import { mmToMeters as m, type ProjectDocument } from '@/domain';
import { wallSolids } from '@/geometry';
import { useTransientStore } from '@/state';
import { mapWall } from './model/scene';
import { wallBasis, wallGeometry, roomSides, wallParts, type Solid } from './model/structure';
import {
  wallCameraBucket,
  wallDisplayHeight,
  wallOutwardSigns,
  type WallDisplay,
} from './model/wallDisplay';
import type { Assets } from './model/assets';
import { OpeningMesh } from './OpeningMesh';

extend({ Group });
const Masonry = memo(
  function Masonry({
    solid,
    assets,
    finishes,
    low,
    ghost,
  }: {
    solid: Solid;
    assets: Assets;
    finishes: string[];
    low: boolean;
    ghost: boolean;
  }) {
    const selected = useTransientStore((s) => s.selection.includes(solid.wallId));
    const geometry = useMemo(
      () =>
        wallGeometry(
          solid,
          low ? Math.min(300, solid.topMm - solid.bottomMm) : solid.topMm - solid.bottomMm,
        ),
      [solid, low],
    );
    useLayoutEffect(() => () => geometry.dispose(), [geometry]);
    return (
      <mesh
        dispose={null}
        geometry={geometry}
        material={
          ghost
            ? assets.finish('ghost')
            : finishes.map((id) => assets.finish(selected ? 'selected' : id))
        }
        castShadow={!ghost}
        receiveShadow={!ghost}
        userData={{ entityId: solid.wallId }}
      />
    );
  },
  (a, b) =>
    a.assets === b.assets &&
    a.low === b.low &&
    a.ghost === b.ghost &&
    JSON.stringify([a.solid, a.finishes]) === JSON.stringify([b.solid, b.finishes]),
);

function Walls({
  assets,
  mode,
  document: doc,
  levelId,
  open,
  high,
  ghost,
}: {
  assets: Assets;
  mode: WallDisplay;
  document: ProjectDocument;
  levelId: string;
  open: boolean;
  high: boolean;
  ghost: boolean;
}) {
  const group = useRef<Group>(null);
  const previous = useRef({ layout: null as object | null, mode, bucket: -1, distance: -1 });
  const { nodes, walls, rooms, openings } = doc;
  const layout = useMemo(() => {
    const points = Object.values(nodes).map((n) => n.position);
    const xs = points.map((p) => p.x),
      zs = points.map((p) => p.y);
    const center: [number, number] = points.length
      ? [m(Math.min(...xs) + Math.max(...xs)) / 2, m(Math.min(...zs) + Math.max(...zs)) / 2]
      : [0, 0];
    const solids = wallSolids(doc, levelId);
    return {
      center,
      solids,
      signs: wallOutwardSigns(doc),
      sides: roomSides(doc),
      boxes: new Map(solids.map((s) => [s.wallId, mapWall(doc, s.wallId)])),
    };
  }, [nodes, doc, levelId]);
  useFrame(({ camera, gl, scene: frameScene, viewport }) => {
    const eye = viewPosition(frameScene, camera);
    if (!group.current) return;
    const { center, boxes, signs } = layout;
    const bucket = mode === 'cutaway' ? wallCameraBucket(eye, center) : -1;
    const distance = mode === 'cutaway' ? Math.hypot(eye.x - center[0], eye.z - center[1]) : 0;
    const last = previous.current;
    if (
      last.layout === layout &&
      last.mode === mode &&
      last.bucket === bucket &&
      Math.abs(last.distance - distance) < 0.001
    )
      return;
    previous.current = { layout, mode, bucket, distance };
    for (const wall of group.current.children) {
      const box = boxes.get(wall.name);
      if (!box) continue;
      const low =
        wallDisplayHeight(box, mode, center, bucket, distance, signs.get(box.id)) < box.size[1];
      for (const part of wall.children) {
        const visible = part.name === 'low' ? low : !low;
        if (part.visible !== visible) {
          part.visible = visible;
          // Reuse the last shadow map during draft drags. Camera refreshes it on release.
          if (gl.getPixelRatio() >= viewport.dpr) gl.shadowMap.needsUpdate = true;
        }
      }
    }
  });
  return (
    <group ref={group} dispose={null}>
      {layout.solids.map((s) => {
        const w = walls[s.wallId];
        if (!w) return null;
        const { origin, yaw, length, local } = wallBasis(s);
        const finishes = ['wall', 'wall', 'wall'];
        const trims = ghost
          ? []
          : [1, -1].flatMap((side, i) => {
              const pair = [w.startNodeId, w.endNodeId];
              const id = layout.sides.get(JSON.stringify(side === 1 ? pair : pair.reverse()));
              const room = id ? rooms[id] : undefined;
              finishes[i] =
                (side === 1 ? w.finishPos : w.finishNeg) ?? room?.wallMaterialId ?? 'wall';
              if (!room) return [];
              const ends = s.footprint
                .map(local)
                .filter((p) => p.y * side > 0)
                .map((p) => p.x);
              const start = Math.min(...ends),
                end = Math.max(...ends);
              return wallParts(s, 60)
                .filter((p) => p.bottom === 0)
                .map((p) => {
                  const a = p.from === 0 ? start : p.from,
                    b = p.to === length ? end : p.to;
                  if (b <= a) return null;
                  return (
                    <mesh
                      key={side + ':' + a}
                      geometry={assets.cube}
                      material={assets.finish('plastic-white')}
                      position={[m((a + b) / 2), m(p.top / 2), side * m(w.thicknessMm / 2 + 6)]}
                      scale={[m(b - a), m(p.top), m(12)]}
                      receiveShadow
                    />
                  );
                });
            });
        return (
          <group
            key={s.wallId}
            name={s.wallId}
            position={[m(origin.x), 0, m(origin.y)]}
            rotation={[0, yaw, 0]}
          >
            <group name="full">
              <Masonry assets={assets} solid={s} ghost={ghost} finishes={finishes} low={false} />
              {trims}
              {!ghost &&
                s.openings.map(({ id }) => {
                  const o = openings[id];
                  return o ? (
                    <OpeningMesh
                      key={id}
                      assets={assets}
                      o={o}
                      thickness={w.thicknessMm}
                      high={high}
                      open={open}
                    />
                  ) : null;
                })}
            </group>
            <group name="low">
              <Masonry assets={assets} solid={s} ghost={ghost} finishes={finishes} low />
              {trims}
            </group>
          </group>
        );
      })}
    </group>
  );
}

export const WallMeshes = memo(
  Walls,
  (a, b) =>
    a.assets === b.assets &&
    a.levelId === b.levelId &&
    a.mode === b.mode &&
    a.high === b.high &&
    a.open === b.open &&
    a.ghost === b.ghost &&
    a.document.nodes === b.document.nodes &&
    a.document.walls === b.document.walls &&
    a.document.rooms === b.document.rooms &&
    a.document.openings === b.document.openings &&
    a.document.levels === b.document.levels,
);
