import { it, expect, vi } from 'vitest';
import { BackSide, Texture } from 'three';
import { createAssets } from './assets';
it('reuses local PBR maps, warns once for missing materials and disposes every texture', async () => {
  const load = vi.fn(() => Promise.resolve(new Texture()));
  const warn = vi.fn();
  const assets = createAssets(load);
  const material = assets.finish('herringbone-parquet');
  expect(assets.finish('herringbone-parquet')).toBe(material);
  const ceiling = assets.finish('ceiling:herringbone-parquet');
  expect(ceiling.side).toBe(BackSide);
  expect(assets.finish('missing-oak').color.getHexString()).toBe('ababab');
  await assets.prepare(16, warn);
  await assets.prepare(16, warn);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(ceiling.normalMap).toBe(material.normalMap);
  expect(material.aoMap).toBe(material.roughnessMap);
  expect(material.map?.anisotropy).toBe(8);
  expect(load).toHaveBeenCalledTimes(3);
  const dispose = vi.spyOn(material.map!, 'dispose');
  assets.dispose();
  await Promise.resolve();
  expect(dispose).toHaveBeenCalledOnce();
});

it('reads paint, tile size and optional texture channels from a catalog loader once', async () => {
  const paint = { id: 'paint-warm', colorHex: '#ffdabc', roughness: 0.65, metalness: 0 };
  const catalog = vi.fn(() =>
    Promise.resolve([
      paint,
      {
        ...paint,
        id: 'oak-catalog',
        tileMm: { w: 500, h: 1000 },
        maps: { base: 'wood-floor/base.webp' },
      },
    ]),
  );
  const load = vi.fn(() => Promise.resolve(new Texture()));
  const assets = createAssets(load, catalog);
  const warn = vi.fn();
  const tint = assets.finish('paint-warm');
  await assets.prepare(8, warn);
  expect(tint.color.getHexString()).toBe('ffdabc');
  expect(tint.roughness).toBe(0.65);
  const floor = assets.finish('oak-catalog');
  await assets.prepare(8, warn);
  expect(catalog).toHaveBeenCalledTimes(1);
  expect(floor.map?.repeat.toArray()).toEqual([2, 1]);
  expect(floor.normalMap).toBeNull();
  expect(load).toHaveBeenCalledWith(
    expect.stringContaining('assets/textures/wood-floor/base.webp'),
  );
  expect(warn).not.toHaveBeenCalled();
  assets.dispose();
});

it('rejects external catalog maps without sending requests or losing offline finishes', async () => {
  const load = vi.fn(() => Promise.resolve(new Texture()));
  const assets = createAssets(load, () =>
    Promise.resolve([
      {
        id: 'bad-map',
        colorHex: '#aaaabb',
        roughness: 0,
        metalness: 0,
        maps: { base: 'https://invalid.example/base.webp' },
      },
    ]),
  );
  const warn = vi.fn();
  assets.finish('bad-map');
  await assets.prepare(8, warn);
  expect(load).not.toHaveBeenCalled();
  expect(warn).toHaveBeenCalled();
  assets.finish('wood-oak');
  await assets.prepare(8, warn);
  expect(load).toHaveBeenCalledTimes(3);
  assets.dispose();
});
