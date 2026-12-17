import { expect, it } from 'vitest';
import { createEmptyProject } from '@/domain';
import { sceneLevelDocument, sceneLevelId } from './sceneLevel';

it('keeps the original document when there is no active floor', () => {
  const document = createEmptyProject('Single floor');
  expect(sceneLevelDocument(document, sceneLevelId({}))).toBe(document);
});

it('scopes the scene to the active floor and omits invisible separators', () => {
  const wall = (id: string, levelId: string, kind: 'wall' | 'separator' = 'wall') => ({
    id,
    levelId,
    kind,
    role: 'unknown' as const,
    startNodeId: 'a',
    endNodeId: 'b',
    heightMm: 2700,
    thicknessMm: 100,
  });
  const room = (id: string, levelId: string) => ({ id, levelId, name: id, nodeIds: [] });
  const document = {
    ...createEmptyProject('Two floors'),
    walls: {
      ground: wall('ground', 'ground'),
      partition: wall('partition', 'ground', 'separator'),
      upper: wall('upper', 'upper'),
    },
    rooms: { ground: room('ground', 'ground'), upper: room('upper', 'upper') },
    nodes: {
      a: { id: 'a', levelId: 'ground', position: { x: 0, y: 0 } },
      b: { id: 'b', levelId: 'upper', position: { x: 0, y: 0 } },
    },
  };
  const ground = sceneLevelDocument(document, sceneLevelId({ activeLevelId: 'ground' }));
  expect(Object.keys(ground.walls)).toEqual(['ground']);
  expect(Object.keys(ground.rooms)).toEqual(['ground']);
  expect(Object.keys(ground.nodes)).toEqual(['a']);
  const upper = sceneLevelDocument(document, 'upper');
  expect(Object.keys(upper.walls)).toEqual(['upper']);
  expect(Object.keys(upper.rooms)).toEqual(['upper']);
  expect(Object.keys(upper.nodes)).toEqual(['b']);
});
