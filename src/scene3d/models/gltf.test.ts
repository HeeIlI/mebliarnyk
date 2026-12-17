import { it, expect } from 'vitest';
import { modelFit, resolveModel } from './gltf';
it('fits a matching model exactly and preserves proportions on mismatch', () => {
  expect(modelFit([2, 1, 1], [4.1, 2, 2])).toEqual({ scale: [2.05, 2, 2], approximate: false });
  expect(modelFit([2, 1, 1], [5, 2, 2])).toEqual({ scale: [2, 2, 2], approximate: true });
  expect(resolveModel('../missing')).toBeUndefined();
  expect(resolveModel('dining-chair-02')).toContain('models/dining-chair-02.glb');
});
