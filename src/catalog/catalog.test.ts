import { it, expect, vi } from 'vitest';
import products from '../../public/catalog/catalog.json';
import { CatalogProduct, loadCatalog, snapshot } from './index';
it('validates products and takes detached snapshots', () => {
  const [first] = products.map((p) => CatalogProduct.parse(p));
  if (!first) throw Error('Empty catalog');
  const before = snapshot(first);
  first.name = 'changed';
  expect(before.name).not.toBe(first.name);
  for (const bad of [
    { currency: undefined },
    { widthMm: 0 },
    { depthMm: 1.2 },
    { productUrl: 'javascript:bad' },
    { observedAt: 'bad' },
  ])
    expect(CatalogProduct.safeParse({ ...first, ...bad }).success).toBe(false);
});
it('drops malformed items and duplicates', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json([...products, products[0], {}])));
  try {
    expect(await loadCatalog()).toMatchObject({ items: products, skipped: 2 });
  } finally {
    vi.unstubAllGlobals();
  }
});
