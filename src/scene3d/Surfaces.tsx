import { viewPosition } from './renderStill';
import { memo, useEffect, useMemo, useRef } from 'react';
import { extend, useFrame } from '@react-three/fiber';
import { ExtrudeGeometry, ShapeGeometry, type Group } from 'three';
import { mmToMeters as m, type ProjectDocument } from '@/domain';
import { roomFloorPolygon, roomPolygon, roomCeilingHeightMm, ceilingZonePolygon } from '@/geometry';
import { contour } from './model/structure';
import { showCeiling } from './model/levels';
import { slabGeometry } from './model/slab';
import type { Assets } from './model/assets';
import type { Preset } from './model/camera';

extend({ ShapeGeometry, ExtrudeGeometry });
type SlabProps = { doc: ProjectDocument; assets: Assets; ghost: boolean };

export const LevelSlab = memo(
  function LevelSlab({ doc, assets, ghost }: SlabProps) {
    const level = doc.levels[Object.values(doc.rooms)[0]?.levelId ?? ''];
    const geometry = useMemo(
      () =>
        level
          ? slabGeometry(
              Object.keys(doc.rooms).map((id) => roomPolygon(doc, id)),
              level.slabMm,
            )
          : null,
      [doc, level],
    );
    useEffect(() => () => geometry?.dispose(), [geometry]);
    if (!level || !geometry) return null;
    return (
      <mesh
        geometry={geometry}
        rotation={[-Math.PI / 2, 0, 0]}
        material={assets.finish(ghost ? 'ghost' : 'slab')}
        position={[0, -m(level.slabMm) - 0.002, 0]}
        receiveShadow={!ghost}
      />
    );
  },
  (a, b) =>
    a.assets === b.assets &&
    a.ghost === b.ghost &&
    a.doc.rooms === b.doc.rooms &&
    a.doc.nodes === b.doc.nodes &&
    a.doc.levels === b.doc.levels,
);

type Props = { doc: ProjectDocument; id: string; assets: Assets; preset: Preset; ghost: boolean };
export const Surfaces = memo(
  function Surfaces({ doc, id, assets, preset, ghost }: Props) {
    const ceiling = useRef<Group>(null);
    const room = doc.rooms[id];
    const level = room && doc.levels[room.levelId];
    const height = roomCeilingHeightMm(doc, id);
    const elevation = m(level?.elevationMm ?? 0);
    useFrame(({ camera, gl, scene: frameScene }) => {
      const eye = viewPosition(frameScene, camera);
      const visible = showCeiling(eye.y, elevation, height, preset);
      if (ceiling.current && visible !== ceiling.current.visible) {
        ceiling.current.visible = visible;
        gl.shadowMap.needsUpdate = true;
      }
    });
    if (!room || !level) return null;
    const shape = contour(roomFloorPolygon(doc, id));
    const finish = (key: string) => assets.finish(ghost ? 'ghost' : key);
    return (
      <>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          userData={{ entityId: id }}
          material={finish(room.floorMaterialId ?? 'floor')}
          receiveShadow={!ghost}
        >
          <shapeGeometry args={[shape]} />
        </mesh>
        {!ghost && (
          <group ref={ceiling} name="ceiling" position={[0, m(height), 0]}>
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              material={finish('ceiling:' + (room.ceilingMaterialId ?? 'plastic-white'))}
              receiveShadow
            >
              <shapeGeometry args={[shape]} />
            </mesh>
            {Object.values(doc.ceilingZones)
              .filter((zone) => zone.roomId === id)
              .map((zone) => {
                const points = ceilingZonePolygon(doc, zone.id);
                return (
                  <group key={zone.id} position={[0, -m(zone.dropMm), 0]}>
                    <mesh
                      rotation={[-Math.PI / 2, 0, 0]}
                      material={finish(zone.materialId ?? 'plastic-white')}
                      receiveShadow
                      castShadow
                    >
                      <extrudeGeometry
                        args={[contour(points), { depth: m(zone.dropMm), bevelEnabled: false }]}
                      />
                    </mesh>
                    {zone.lightStrip &&
                      points.map((p, i) => {
                        const q = points[(i + 1) % points.length] ?? p;
                        const dx = q.x - p.x,
                          dz = q.y - p.y;
                        return (
                          <mesh
                            key={i}
                            geometry={assets.cube}
                            material={finish('light-warm')}
                            position={[m(p.x + dx / 2), 0, m(p.y + dz / 2)]}
                            rotation={[0, -Math.atan2(dz, dx), 0]}
                            scale={[m(Math.hypot(dx, dz)), m(10), m(10)]}
                          />
                        );
                      })}
                  </group>
                );
              })}
          </group>
        )}
      </>
    );
  },
  (a, b) =>
    a.id === b.id &&
    a.assets === b.assets &&
    a.preset === b.preset &&
    a.ghost === b.ghost &&
    a.doc.rooms[a.id] === b.doc.rooms[b.id] &&
    a.doc.nodes === b.doc.nodes &&
    a.doc.walls === b.doc.walls &&
    a.doc.levels === b.doc.levels &&
    a.doc.ceilingZones === b.doc.ceilingZones,
);
