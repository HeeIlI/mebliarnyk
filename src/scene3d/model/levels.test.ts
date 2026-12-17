import { it, expect } from 'vitest';
import { ProjectDocument } from '@/domain';
import apartment from '../../../fixtures/v1/apartment-2-levels.json';
import { visibleLevels, showCeiling } from './levels';
const doc = ProjectDocument.parse(apartment);
it('keeps the active and nearest lower level, filters overhead ceilings', () => {
  const levels = Object.values(doc.levels).sort((a, b) => a.order - b.order);
  expect(visibleLevels(doc, levels[1]!.id, 'ghost-below').map((s) => s.ghost)).toEqual([
    true,
    false,
  ]);
  expect(visibleLevels(doc, levels[0]!.id, 'active')).toHaveLength(1);
  expect(visibleLevels(doc, levels[0]!.id, 'all')).toHaveLength(2);
  expect(showCeiling(1.8, 0, 2700, 'perspective')).toBe(true);
  expect(showCeiling(3.8, 0, 2700, 'perspective')).toBe(false);
  expect(showCeiling(4, 3, 2700, 'top')).toBe(false);
});
