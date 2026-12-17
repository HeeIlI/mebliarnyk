import { expect, it, vi } from 'vitest';
import { createEmptyProject, type Furniture } from '@/domain';
import { rectRoom } from '@/geometry';
import { buildSceneModel, mapFurniture } from './scene';
import { fitCamera } from './camera';
import { canCreateWebGLContext, disposeAll, fabric, isClick } from './resources';

it('uses negative yaw, centre pivots and metres', () => {
  const { nodes, walls, room } = rectRoom({ x: 0, y: 0, widthMm: 3600, depthMm: 4200, name: 'A' });
  const doc = { ...createEmptyProject('A'), nodes, walls, rooms: { [room.id]: room } };
  const sofa: Furniture = {
    id: 's',
    levelId: Object.keys(doc.levels)[0] ?? '',
    mount: 'floor',
    elevationMm: 0,
    categoryId: 'sofa',
    widthMm: 2000,
    depthMm: 950,
    heightMm: 850,
    name: 'S',
    rotationDeg: 90,
    position: { x: -1000, y: -700 },
  };
  doc.furniture.s = sofa;
  const model = buildSceneModel(doc);
  expect(buildSceneModel(doc)).toBe(model);
  expect(model.walls[0]?.position).toEqual([1.8, 1.35, 0]);
  expect(model.walls[0]?.size).toEqual([3.6, 2.7, 0.1]);
  expect(model.walls[1]?.yaw).toBeCloseTo(-Math.PI / 2);
  expect(model.floors[0]?.points).toEqual([
    [0, 0],
    [3.6, 0],
    [3.6, 4.2],
    [0, 4.2],
  ]);
  expect(model.furniture[0]).toEqual(mapFurniture(sofa));
  expect(model.furniture[0]).toMatchObject({
    position: [-1, 0.425, -0.7],
    size: [2, 0.85, 0.95],
    yaw: -Math.PI / 2,
  });
});
it('handles empty plans', () => {
  expect(buildSceneModel(createEmptyProject('A'))).toEqual({
    walls: [],
    floors: [],
    furniture: [],
  });
  expect(fitCamera(null, 45, 1).target).toEqual([0, 1.35, 0]);
});
it('fits long rooms into portrait and landscape views', () => {
  const bounds = { minX: -20000, maxX: 5000, minY: 1000, maxY: 1100 };
  const portrait = fitCamera(bounds, 45, 0.3);
  const landscape = fitCamera(bounds, 45, 2);
  expect(landscape.target).toEqual([-7.5, 1.35, 1.05]);
  expect(portrait.position[1]).toBeGreaterThan(landscape.position[1]);
  const top = fitCamera(bounds, 45, 0.5, 'top');
  expect(top.position[0]).toBe(-7.5);
  expect(top.position[1]).toBeGreaterThan(12.5 / (0.5 * Math.tan(Math.PI / 8)) + 2.7);
});
it('falls back on blocked and throwing WebGL context factories', () => {
  expect(canCreateWebGLContext(() => null)).toBe(false);
  expect(
    canCreateWebGLContext(() => {
      throw new Error('blocked');
    }),
  ).toBe(false);
  expect(canCreateWebGLContext(() => ({}))).toBe(true);
});
it('uses a palette per kind and releases resources once', () => {
  expect(new Set(Object.values(fabric)).size).toBe(6);
  const a = { dispose: vi.fn() },
    b = { dispose: vi.fn() };
  disposeAll([a, b, a]);
  expect(a.dispose).toHaveBeenCalledOnce();
  expect(b.dispose).toHaveBeenCalledOnce();
});
it('distinguishes an orbit from a click', () => {
  expect(isClick([10, 10], [12, 12])).toBe(true);
  expect(isClick([10, 10], [10, 14])).toBe(false);
});
