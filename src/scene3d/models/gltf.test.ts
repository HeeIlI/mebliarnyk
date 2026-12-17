import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { it, expect, vi } from 'vitest';
import { acquireModel, modelFit, resolveModel } from './gltf';

const { loadAsync } = vi.hoisted(() => ({ loadAsync: vi.fn() }));
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    setMeshoptDecoder() {
      return this;
    }
    loadAsync = loadAsync;
  },
}));

it('fits a matching model exactly and preserves proportions on mismatch', () => {
  expect(modelFit([2, 1, 1], [4.1, 2, 2])).toEqual({ scale: [2.05, 2, 2], approximate: false });
  expect(modelFit([2, 1, 1], [5, 2, 2])).toEqual({ scale: [2, 2, 2], approximate: true });
  expect(resolveModel('../missing')).toBeUndefined();
  expect(resolveModel('dining-chair-02')).toContain('models/dining-chair-02.glb');
});

it('shares a pending load across a remount and disposes once after the last release', async ({
  onTestFinished,
}) => {
  class Bitmap {
    close = vi.fn();
  }
  vi.stubGlobal('ImageBitmap', Bitmap);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const bitmap = new Bitmap();
  const scene = new Group();
  const geometry = new BoxGeometry();
  const texture = new Texture();
  texture.source.data = bitmap;
  const normalMap = new Texture();
  normalMap.source.data = bitmap;
  const material = new MeshStandardMaterial({ map: texture, normalMap });
  scene.add(new Mesh(geometry, material), new Mesh(geometry, material));
  const disposals = [geometry, material, texture, normalMap].map((resource) =>
    vi.spyOn(resource, 'dispose'),
  );
  disposals.push(bitmap.close);
  loadAsync.mockResolvedValueOnce({ scene });

  const first = acquireModel('shared.glb');
  first.release();
  const second = acquireModel('shared.glb');
  const third = acquireModel('shared.glb');
  expect(second.pending).toBe(first.pending);
  expect(third.pending).toBe(second.pending);
  await second.pending;
  second.release();
  second.release();
  await Promise.resolve();
  for (const dispose of disposals) expect(dispose).not.toHaveBeenCalled();
  third.release();
  await Promise.resolve();
  for (const dispose of disposals) expect(dispose).toHaveBeenCalledTimes(1);
});

it('retries a failed URL without letting an old release evict the retry', async () => {
  const scene = new Group().add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
  loadAsync.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ scene });
  const failed = acquireModel('retry.glb');
  await expect(failed.pending).rejects.toThrow('offline');

  const retry = acquireModel('retry.glb');
  failed.release();
  const other = acquireModel('retry.glb');
  expect(other.pending).toBe(retry.pending);
  await expect(retry.pending).resolves.toMatchObject({ size: [1, 1, 1] });
  retry.release();
  other.release();
});
