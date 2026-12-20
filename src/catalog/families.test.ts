import { test, expect, vi } from 'vitest';
import materialsData from '../../public/catalog/materials.json';
import { getParametricGenerator } from '@/domain';
import {
  loadCatalogIndex,
  loadMaterials,
  loadProduct,
  searchCatalog,
  toFurnitureInput,
  CatalogProduct,
} from './index';
test('provides distinct generic products with traceable dimensions, styles and mount', async () => {
  const { items, categories, styles } = loadCatalogIndex();
  expect(new Set(items.map((p) => p.id)).size).toBe(items.length);
  expect(items.length).toBeGreaterThanOrEqual(1500);
  expect(categories.length).toBeGreaterThanOrEqual(45);
  expect(styles.length).toBeGreaterThanOrEqual(8);
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(materialsData)));
  const materials = await loadMaterials();
  vi.unstubAllGlobals();
  expect(new Set(materials.map((m) => m.id)).size).toBeGreaterThanOrEqual(60);
  for (const item of items) {
    expect(getParametricGenerator(item.categoryId)).toBeDefined();
    expect(CatalogProduct.safeParse(item).success).toBe(true);
    expect(item.unitPriceMinor).toBeUndefined();
    expect(item.retailer).toBeUndefined();
  }
  const light = items.find((p) => p.categoryId === 'lamp-spot');
  if (!light) throw Error();
  expect(loadProduct(light.id)).toEqual(light);
  expect(toFurnitureInput(light, { x: 0, y: 0 }, 'room')).toMatchObject({
    mount: 'ceiling',
    widthMm: light.widthMm,
  });
});
test('matches Ukrainian synonyms, sizes and typos and allows rotated placement', () => {
  expect(
    searchCatalog('шафа купе 180')
      .slice(0, 5)
      .some((i) => i.categoryId === 'wardrobe-sliding' && i.widthMm === 1800),
  ).toBe(true);
  expect(searchCatalog('софа 200')[0]?.categoryId).toBe('sofa');
  expect(searchCatalog('ліжкко 160')[0]?.categoryId).toBe('bed');
  const result = searchCatalog('ліжко 160', {
    categoryId: 'bed',
    styleId: 'loft',
    fits: { w: 2000, d: 1600, h: 1500 },
  });
  expect(result).toHaveLength(1);
  expect(result[0]?.styleIds).toEqual(['loft']);
  expect(searchCatalog('ліжко', { hasPrice: true })).toEqual([]);
});
