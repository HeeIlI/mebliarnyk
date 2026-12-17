import { it, expect } from 'vitest';
import { ProjectDocument } from '@/domain';
import apartment from '../../../fixtures/v1/apartment-2-levels.json';
import { cameraRoom, hideUpper, visibleLevels, showCeiling } from './levels';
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

it('hides upper floors when the camera is inside an active room in three dimensions', () => {
  const lower = 'apartment:L1';
  const upper = 'apartment:L2';
  const camera = { x: 1, y: 1.5, z: 1 };
  expect(hideUpper(doc, lower, camera)).toBe(true);
  expect(hideUpper(doc, upper, camera)).toBe(false);
  expect(hideUpper(doc, lower, { ...camera, x: -1 })).toBe(false);
  expect(hideUpper(doc, lower, { ...camera, y: 3 })).toBe(false);
  expect(cameraRoom(doc, upper, { ...camera, y: 4 })).toBeDefined();
});
