import { mmToMeters, type ProjectDocument } from '@/domain';
import { roomPolygon } from '@/geometry';
import type { WallBox } from './scene';

export type WallDisplay = '3d-full' | 'cutaway' | 'low';

type FloorCenter = readonly [x: number, z: number];
const BUCKET_COUNT = 24;
const STEP = (2 * Math.PI) / BUCKET_COUNT;
const LOW_HEIGHT = mmToMeters(300);
const EPSILON = 1e-9;

export function wallOutwardSigns(doc: ProjectDocument): Map<string, 1 | -1 | 0> {
  const occupiedSides = new Set<string>();
  const edge = (start: string, end: string) => JSON.stringify([start, end]);
  for (const { id, nodeIds } of Object.values(doc.rooms)) {
    const points = roomPolygon(doc, id);
    let signedArea = 0;
    for (const [i, a] of points.entries()) {
      const b = points[(i + 1) % points.length] ?? a;
      signedArea += a.x * b.y - a.y * b.x;
    }
    // Store every edge oriented with the room on its positive-normal side.
    for (const [i, a] of nodeIds.entries()) {
      const b = nodeIds[(i + 1) % nodeIds.length] ?? a;
      occupiedSides.add(signedArea > 0 ? edge(a, b) : edge(b, a));
    }
  }

  const signs = new Map<string, 1 | -1 | 0>();
  for (const { id, startNodeId: a, endNodeId: b } of Object.values(doc.walls)) {
    const positive = occupiedSides.has(edge(a, b));
    const negative = occupiedSides.has(edge(b, a));
    if (positive || negative) signs.set(id, positive === negative ? 0 : positive ? -1 : 1);
  }
  return signs;
}

export function wallCameraBucket(camera: { x: number; z: number }, [x, z]: FloorCenter): number {
  const angle = Math.atan2(camera.z - z, camera.x - x);
  return (Math.round(angle / STEP) + BUCKET_COUNT) % BUCKET_COUNT;
}

export function wallDisplayHeight(
  wall: WallBox,
  mode: WallDisplay,
  [centerX, centerZ]: FloorCenter,
  bucket: number,
  cameraDistance: number,
  outwardSign?: 1 | -1 | 0,
): number {
  const height = wall.size[1];
  if (mode === '3d-full') return height;
  if (mode === 'low') return Math.min(height, LOW_HEIGHT);

  const dx = wall.position[0] - centerX;
  const dz = wall.position[2] - centerZ;
  const cameraX = Math.cos(bucket * STEP);
  const cameraZ = Math.sin(bucket * STEP);
  const projection = dx * cameraX + dz * cameraZ;
  if (projection <= EPSILON || projection >= cameraDistance) return height;

  // A box's positive local Z is the normal to its wall axis. Fall back to the
  // face farther from the floor center if the room topology is unavailable.
  const normalX = Math.sin(wall.yaw);
  const normalZ = Math.cos(wall.yaw);
  const outward = outwardSign ?? Math.sign(dx * normalX + dz * normalZ);
  const facing =
    outward *
    ((cameraDistance * cameraX - dx) * normalX + (cameraDistance * cameraZ - dz) * normalZ);
  return facing > EPSILON ? Math.min(height, LOW_HEIGHT) : height;
}
