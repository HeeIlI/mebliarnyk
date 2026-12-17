import { expect, it } from 'vitest';
import { createEmptyProject } from '@/domain';
import {
  getDocument,
  replaceDocument,
  undo,
  redo,
  renameProject,
  useTransientStore,
} from './index';
it('restores content and the active level through history', () => {
  const original = createEmptyProject('A');
  original.updatedAt = '2020-01-01T00:00:00.000Z';
  replaceDocument(original);
  renameProject('B');
  const changed = getDocument();
  undo();
  expect(getDocument()).toEqual({ ...original, updatedAt: getDocument().updatedAt });
  redo();
  expect(getDocument()).toEqual({ ...changed, updatedAt: getDocument().updatedAt });
  expect(useTransientStore.getState().activeLevelId).toBe(Object.keys(original.levels)[0]);
});
