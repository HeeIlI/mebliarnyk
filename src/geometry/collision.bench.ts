import { test, expect } from 'vitest';
import { createEmptyProject } from '@/domain';
import { rectRoom, roomAreaM2, findCollisions } from './index';

const { nodes, walls, room } = rectRoom({ x: 0, y: 0, widthMm: 20000, depthMm: 10000, name: 'A' });
const doc = { ...createEmptyProject('Bench'), nodes, walls, rooms: { [room.id]: room } };
for (let i = 0; i < 200; i++) {
  const id = String(i);
  doc.furniture[id] = {
    levelId: 'L1',
    mount: 'floor',
    elevationMm: 0,
    categoryId: 'chair',
    name: 'Chair',
    id,
    widthMm: 700,
    depthMm: 700,
    heightMm: 800,
    position: { x: (i % 20) * 950, y: Math.floor(i / 20) * 900 },
    rotationDeg: (i % 4) * 15,
  };
}
test('collisions / 200 items', async ({ bench }) => {
  const result = await bench('findCollisions', () => {
    findCollisions(doc);
  }).run();
  expect(result.latency.mean).toBeLessThanOrEqual(4);
});
test('floor area', async ({ bench }) => {
  await bench('roomAreaM2', () => {
    roomAreaM2(doc, room.id);
  }).run();
});
