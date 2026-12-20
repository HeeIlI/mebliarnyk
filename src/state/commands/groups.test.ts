import { beforeEach, it, expect } from 'vitest';
import { ProjectDocument } from '@/domain';
import apartment from '../../../fixtures/v1/apartment-2-levels.json';
import {
  deleteSelection,
  duplicateSelection,
  moveSelection,
  getDocument,
  useTransientStore,
  replaceDocument,
  undo,
  redo,
  setFurnitureLocked,
  setFurnitureProduct,
  setFurnitureDetails,
} from '../index';
const ui = useTransientStore.getState;
const ids = ['item-1', 'item-2'];
beforeEach(() => {
  replaceDocument(ProjectDocument.parse(apartment));
  ui().select(ids);
});
it('moves every item and duplicates the group at 200 mm in a single step', () => {
  const before = getDocument().furniture;
  expect(moveSelection({ x: 10, y: -10 }).ok).toBe(true);
  expect(getDocument().furniture['item-2']?.position.x).toBe(
    (before['item-2']?.position.x ?? 0) + 10,
  );
  undo();
  expect(getDocument().furniture).toEqual(before);
  expect(duplicateSelection().ok).toBe(true);
  const copies = ui().selection;
  expect(copies).toHaveLength(2);
  expect(getDocument().furniture[copies[0] ?? '']?.position.y).toBe(
    (before['item-1']?.position.y ?? 0) + 200,
  );
  undo();
  expect(getDocument().furniture).toEqual(before);
  redo();
  expect(getDocument().furniture[copies[1] ?? '']).toBeDefined();
});
it('deletes furniture and a wall with openings as a reversible transaction', () => {
  const wall = 'apartment:L1-w0';
  ui().select([wall, 'item-1']);
  const before = getDocument();
  expect(deleteSelection().ok).toBe(true);
  expect(getDocument().walls[wall]).toBeUndefined();
  expect(getDocument().furniture['item-1']).toBeUndefined();
  expect(Object.values(getDocument().openings).some((o) => o.wallId === wall)).toBe(false);
  expect(ProjectDocument.safeParse(getDocument()).success).toBe(true);
  undo();
  expect({ ...getDocument(), updatedAt: before.updatedAt }).toEqual(before);
});
it('rejects the whole action on locked items', () => {
  setFurnitureLocked('item-2', true);
  const doc = getDocument();
  for (const result of [
    duplicateSelection(),
    moveSelection({ x: 10, y: 20 }),
    deleteSelection(),
    setFurnitureDetails('item-2', { mount: 'ceiling' }),
  ]) {
    expect(result).toEqual({ ok: false, reason: 'locked' });
  }
  expect(getDocument()).toBe(doc);
});
it('replaces product metadata and applies an explicit size policy', () => {
  const input = {
    name: 'Ліжко',
    categoryId: 'bed',
    product: { productId: 'bed', name: 'Ліжко', quantity: 1 },
    modelId: 'bed',
  };
  const width = getDocument().furniture['item-1']?.widthMm;
  expect(setFurnitureProduct('item-1', input, 'take-product').ok).toBe(false);
  expect(setFurnitureProduct('item-1', input, 'keep-current').ok).toBe(true);
  expect(getDocument().furniture['item-1']).toMatchObject({ ...input, widthMm: width });
  undo();
  expect(getDocument().furniture['item-1']?.categoryId).toBe('sofa');
});
