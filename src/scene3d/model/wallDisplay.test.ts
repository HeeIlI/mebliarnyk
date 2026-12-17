import { expect, it } from 'vitest';
import { createEmptyProject } from '@/domain';
import type { WallBox } from './scene';
import { wallCameraBucket, wallDisplayHeight, wallOutwardSigns } from './wallDisplay';

const center = [0, 0] as const;
const front: WallBox = { id: 'front', position: [0, 1.35, 2], size: [4, 2.7, 0.1], yaw: 0 };
const back: WallBox = { ...front, id: 'back', position: [0, 1.35, -2] };

it('groups camera azimuth into 15 degree buckets around the floor center', () => {
  const around = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return wallCameraBucket({ x: 10 + 5 * Math.cos(angle), z: -8 + 5 * Math.sin(angle) }, [10, -8]);
  };
  expect(around(1)).toBe(around(359));
  expect(around(7)).toBe(around(0));
  expect(around(8)).not.toBe(around(0));
});

it('cuts only the outside wall in front of the floor center', () => {
  const azimuth = wallCameraBucket({ x: 0, z: 8 }, center);
  expect(wallDisplayHeight(front, 'cutaway', center, azimuth, 8)).toBe(0.3);
  expect(wallDisplayHeight(back, 'cutaway', center, azimuth, 8)).toBe(2.7);
  expect(wallDisplayHeight(front, 'cutaway', center, azimuth, 1)).toBe(2.7);
  expect(wallDisplayHeight(front, 'cutaway', center, azimuth, 8, 0)).toBe(2.7);
  expect(wallDisplayHeight(front, 'cutaway', center, azimuth, 8, -1)).toBe(2.7);
  expect(wallDisplayHeight({ ...front, yaw: Math.PI }, 'cutaway', center, azimuth, 8)).toBe(0.3);
});

it('keeps side walls and supports full and low views without growing short walls', () => {
  const azimuth = wallCameraBucket({ x: 0, z: 8 }, center);
  const side: WallBox = { ...front, position: [2, 1.35, 1], yaw: Math.PI / 2 };
  expect(wallDisplayHeight(side, 'cutaway', center, azimuth, 8)).toBe(2.7);
  expect(wallDisplayHeight(front, '3d-full', center, azimuth, 8)).toBe(2.7);
  expect(wallDisplayHeight(back, 'low', center, azimuth, 8)).toBe(0.3);
  expect(wallDisplayHeight({ ...front, size: [4, 0.2, 0.1] }, 'low', center, azimuth, 8)).toBe(0.2);
});

it('derives outward sides from room winding and preserves walls shared across rooms', () => {
  const doc = createEmptyProject('Topology');
  for (const [id, x, y] of [
    ['a', 0, 0],
    ['b', 1000, 0],
    ['c', 1000, 1000],
    ['d', 0, 1000],
    ['e', 2000, 0],
    ['f', 2000, 1000],
  ] as const) {
    const node = { id, levelId: 'level-1', position: { x, y } };
    doc.nodes[id] = node;
  }
  const wall = (id: string, startNodeId: string, endNodeId: string) => ({
    id,
    levelId: 'level-1',
    kind: 'wall' as const,
    startNodeId,
    endNodeId,
    heightMm: 2700,
    thicknessMm: 100,
    role: 'unknown' as const,
  });
  doc.walls = {
    north: wall('north', 'a', 'b'),
    northReversed: wall('northReversed', 'e', 'b'),
    shared: wall('shared', 'b', 'c'),
    unbounded: wall('unbounded', 'a', 'e'),
  };
  const room = (id: string, nodeIds: string[]) => ({ id, levelId: 'level-1', name: id, nodeIds });
  doc.rooms = {
    left: room('left', ['a', 'b', 'c', 'd']),
    right: room('right', ['b', 'c', 'f', 'e']),
  };
  const signs = wallOutwardSigns(doc);
  expect(signs.get('north')).toBe(-1);
  expect(signs.get('northReversed')).toBe(1);
  expect(signs.get('shared')).toBe(0);
  expect(signs.get('unbounded')).toBeUndefined();
});
