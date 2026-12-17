import { it, expect } from 'vitest';
import { createEmptyProject, type Furniture } from '@/domain';
import { computeBudget } from './index';
it('keeps integer amounts and separates unknown, free and mixed-currency items', () => {
  const doc = createEmptyProject('A');
  expect(computeBudget(doc).lines).toHaveLength(0);
  function item(id: string, price?: number, currency = 'UAH', quantity = 1): Furniture {
    return {
      id,
      name: id,
      levelId: Object.keys(doc.levels)[0] ?? '',
      mount: 'floor',
      elevationMm: 0,
      categoryId: 'chair',
      position: { x: 0, y: 0 },
      rotationDeg: 0,
      widthMm: 100,
      depthMm: 100,
      heightMm: 100,
      product: { name: id, unitPriceMinor: price, currency, quantity },
    };
  }
  doc.furniture = {
    a: item('a', 105, 'UAH', 3),
    b: item('b', 0),
    c: item('c', 1, 'EUR'),
    d: item('d'),
    e: { ...item('e'), product: undefined },
    f: item('f', 10),
  };
  expect(computeBudget(doc)).toMatchObject({
    totalsByCurrency: { UAH: 325, EUR: 1 },
    unknownPriceIds: ['d', 'e'],
  });
});
