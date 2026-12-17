import { useMemo, useRef } from 'react';
import { extend, useFrame } from '@react-three/fiber';
import { Group, type BoxGeometry, type MeshStandardMaterial } from 'three';
import { mmToMeters, type ProjectDocument } from '@/domain';
import { getDocument } from '@/state';
import { mapWall } from './model/scene';
import {
  wallCameraBucket,
  wallDisplayHeight,
  wallOutwardSigns,
  type WallDisplay,
} from './model/wallDisplay';

extend({ Group });

export function WallMeshes({
  assets,
  mode,
  document,
}: {
  assets: { cube: BoxGeometry; materials: { wall: MeshStandardMaterial } };
  mode: WallDisplay;
  document: ProjectDocument;
}) {
  const group = useRef<Group>(null);
  const previous = useRef({ layout: null as object | null, mode, bucket: -1, distance: -1 });
  const { walls, nodes, rooms } = document;
  const layout = useMemo(() => {
    const doc = { ...getDocument(), walls, nodes, rooms };
    const points = Object.values(nodes).map(({ position }) => position);
    const xs = points.map(({ x }) => x);
    const zs = points.map(({ y }) => y);
    const center = points.length
      ? ([
          mmToMeters(Math.min(...xs) + Math.max(...xs)) / 2,
          mmToMeters(Math.min(...zs) + Math.max(...zs)) / 2,
        ] as const)
      : ([0, 0] as const);
    return {
      boxes: new Map(Object.keys(walls).map((id) => [id, mapWall(doc, id)])),
      center,
      signs: wallOutwardSigns(doc),
    };
  }, [walls, nodes, rooms]);

  useFrame(({ camera, gl }) => {
    if (!group.current) return;
    const { center, boxes, signs } = layout;
    const bucket = mode === 'cutaway' ? wallCameraBucket(camera.position, center) : -1;
    const distance =
      mode === 'cutaway'
        ? Math.hypot(camera.position.x - center[0], camera.position.z - center[1])
        : 0;
    const last = previous.current;
    if (
      last.layout === layout &&
      last.mode === mode &&
      last.bucket === bucket &&
      Math.abs(last.distance - distance) < 0.001
    )
      return;
    previous.current = { layout, mode, bucket, distance };
    for (const mesh of group.current.children) {
      const box = boxes.get(mesh.name);
      if (!box) continue;
      const height = wallDisplayHeight(box, mode, center, bucket, distance, signs.get(box.id));
      if (mesh.scale.y !== height) {
        mesh.scale.y = height;
        mesh.position.y = box.position[1] - (box.size[1] - height) / 2;
        gl.shadowMap.needsUpdate = true;
      }
    }
  });

  return (
    <group ref={group} dispose={null}>
      {[...layout.boxes.values()].map((box) => (
        <mesh
          key={box.id}
          name={box.id}
          userData={{ wall: true }}
          position={box.position}
          scale={box.size}
          rotation={[0, box.yaw, 0]}
          geometry={assets.cube}
          material={assets.materials.wall}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}
