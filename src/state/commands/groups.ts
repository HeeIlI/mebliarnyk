import { Furniture, getParametricGenerator, MAX_FURNITURE, newId, type Point } from '@/domain';
import { execute, fail, getDocument, transaction } from '../store';
import { useTransientStore } from '../transient';
import { deleteRoomRecipe } from './structure/rooms';
import { deleteWallsRecipe } from './structure/wallTopology';

function shift(delta: Point, duplicate: boolean) {
  const { selection: ids, select } = useTransientStore.getState();
  if (!ids.length) return fail('empty');
  const copies: string[] = [];
  const result = transaction(duplicate ? 'duplicateSelection' : 'moveSelection', (run) =>
    run((doc) => {
      if (duplicate && Object.keys(doc.furniture).length + ids.length > MAX_FURNITURE)
        return fail('limit');
      for (const id of ids) {
        const item = doc.furniture[id];
        if (!item || !Object.hasOwn(doc.furniture, id)) return fail('missing');
        if (item.locked) return fail('locked');
        const next = duplicate ? newId() : id;
        const parsed = Furniture.safeParse({
          ...item,
          id: next,
          position: { x: item.position.x + delta.x, y: item.position.y + delta.y },
        });
        if (!parsed.success) return fail('invalid');
        doc.furniture[next] = parsed.data;
        copies.push(next);
      }
    }),
  );
  if (duplicate && result.ok) select(copies);
  return result;
}
export const moveSelection = (delta: Point) => shift(delta, false);
export const duplicateSelection = () => shift({ x: 200, y: 200 }, true);

export function deleteSelection() {
  const ids = useTransientStore.getState().selection;
  if (!ids.length) return fail('empty');
  const before = getDocument();
  if (ids.some((id) => before.furniture[id]?.locked || before.underlays[id]?.locked))
    return fail('locked');
  return transaction('deleteSelection', (run) =>
    run((doc) => {
      for (const id of ids) {
        if (Object.hasOwn(before.rooms, id)) {
          const result = deleteRoomRecipe(doc, id);
          if (!result.ok) return result;
        } else if (Object.hasOwn(before.furniture, id)) delete doc.furniture[id];
        else if (Object.hasOwn(before.openings, id)) delete doc.openings[id];
        else if (Object.hasOwn(before.ceilingZones, id)) delete doc.ceilingZones[id];
        else if (Object.hasOwn(before.underlays, id)) delete doc.underlays[id];
        else if (!Object.hasOwn(before.walls, id)) return fail('missing');
      }
      return deleteWallsRecipe(
        doc,
        ids.filter((id) => Object.hasOwn(doc.walls, id)),
      );
    }),
  );
}

type Replacement = Pick<
  Furniture,
  'name' | 'categoryId' | 'product' | 'modelId' | 'params' | 'materials'
> &
  Partial<Pick<Furniture, 'widthMm' | 'depthMm' | 'heightMm'>>;
export function setFurnitureProduct(
  id: string,
  input: Replacement,
  policy: 'take-product' | 'keep-current',
) {
  const current = getDocument().furniture[id];
  if (!current || !Object.hasOwn(getDocument().furniture, id)) return fail('missing');
  if (current.locked) return fail('locked');
  const { name, categoryId, product, modelId, params, materials } = input;
  const { widthMm, depthMm, heightMm } = policy === 'take-product' ? input : current;
  const candidate = Furniture.safeParse({
    ...current,
    name,
    categoryId,
    product,
    modelId,
    params,
    materials,
    widthMm,
    depthMm,
    heightMm,
  });
  if (!candidate.success) return fail('invalid');
  return execute('setFurnitureProduct', (doc) => {
    doc.furniture[id] = candidate.data;
  });
}

type Details = Partial<
  Pick<Furniture, 'mount' | 'elevationMm' | 'mirrored' | 'params' | 'materials'>
>;
export function setFurnitureDetails(id: string, change: Details) {
  const item = getDocument().furniture[id];
  if (!item || !Object.hasOwn(getDocument().furniture, id)) return fail('missing');
  if (item.locked) return fail('locked');
  if (
    Object.keys(change).some(
      (key) => !['mount', 'elevationMm', 'mirrored', 'params', 'materials'].includes(key),
    )
  )
    return fail('invalid');
  const generator = getParametricGenerator(item.categoryId);
  if (change.params && !generator?.paramsSchema.safeParse(change.params).success)
    return fail('invalid');
  if (
    change.materials &&
    Object.keys(change.materials).some(
      (key) => !generator || !Object.hasOwn(generator.materialSlots, key),
    )
  )
    return fail('invalid');
  const parsed = Furniture.safeParse({ ...item, ...change });
  if (!parsed.success) return fail('invalid');
  return execute('setFurnitureDetails', (doc) => {
    doc.furniture[id] = parsed.data;
  });
}
