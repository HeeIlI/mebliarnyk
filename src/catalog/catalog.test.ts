import { it, expect, vi } from 'vitest';
import products from '../../public/catalog/catalog.json';
import sources from '../../public/catalog/sources.json';
import { CatalogProduct, loadCatalog, snapshot } from './index';
it('validates products and takes detached snapshots', () => {
  const first = CatalogProduct.parse(
    products.find((product) => product.unitPriceMinor !== undefined),
  );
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

it('ships 400 verified products from five registered stores without duplicate links', () => {
  const parsed = products.map((raw) => CatalogProduct.parse(raw));
  expect(parsed).toHaveLength(400);
  expect(new Set(parsed.map((product) => product.id)).size).toBe(400);
  expect(new Set(parsed.map((product) => product.productUrl)).size).toBe(400);

  const storeCounts = new Map<string | undefined, number>();
  for (const product of parsed) {
    expect(product).toMatchObject({ kind: 'product' });
    expect(product.sourceId).not.toBe('manual-test');
    expect(product.observedAt).toBeDefined();
    const source = sources.find(({ id }) => id === product.sourceId);
    expect(source?.name).toBe(product.retailer);
    storeCounts.set(product.retailer, (storeCounts.get(product.retailer) ?? 0) + 1);
  }
  expect([...storeCounts.values()]).toEqual([80, 80, 80, 80, 80]);
});

it('rejects a product link that points outside its registered retailer', () => {
  const product = products.find(({ retailer }) => retailer === 'Епіцентр');
  if (!product) throw Error('Missing Epicentr sample');
  for (const productUrl of [
    'https://epicentrk.ua.example.org/ua/shop/item.html',
    'https://someone@epicentrk.ua/ua/shop/item.html',
    'http://epicentrk.ua/ua/shop/item.html',
  ]) {
    expect(CatalogProduct.safeParse({ ...product, productUrl }).success).toBe(false);
  }
});
