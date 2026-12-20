import { test, expect } from 'vitest';
import { loadCatalogIndex, searchCatalog } from './index';
test('catalog queries over generated products', async ({ bench }) => {
  const start = performance.now();
  expect(loadCatalogIndex().items.length).toBeGreaterThanOrEqual(1500);
  searchCatalog('шафа купе 180');
  expect(performance.now() - start).toBeLessThan(150);
  const result = await bench('wardrobe by width', () => {
    searchCatalog('шафа купе 180');
  }).run();
  expect(result.latency.mean).toBeLessThan(10);
});
