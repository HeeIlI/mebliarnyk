import { Furniture, MAX_FURNITURE, newId, Point } from '@/domain';
import { normalizeDeg } from '@/geometry';
import { execute, fail, getDocument, type CommandOptions, type CommandResult } from '../store';
import { useTransientStore } from '../transient';

function find(id: string) {
  const { furniture } = getDocument();
  return Object.hasOwn(furniture, id) ? furniture[id] : undefined;
}
function insert(input: Omit<Furniture, 'id'>, label: string): CommandResult {
  if (Object.keys(getDocument().furniture).length >= MAX_FURNITURE) return fail('limit');
  const id = newId();
  if (!Object.hasOwn(getDocument().levels, input.levelId)) return fail('missing');
  const result = Furniture.safeParse({ ...input, id });
  if (!result.success) return fail('invalid');
  execute(label, (draft) => {
    draft.furniture[id] = result.data;
  });
  useTransientStore.getState().select([id]);
  return { ok: true, id };
}
export function addFurniture(input: Omit<Furniture, 'id'>) {
  return insert(input, 'addFurniture');
}
export function duplicateFurniture(id: string) {
  const item = find(id);
  if (!item) return fail('missing');
  const { x, y } = item.position;
  return insert({ ...item, position: { x: x + 200, y: y + 200 } }, 'duplicateFurniture');
}
export function moveFurniture(
  id: string,
  position: Point,
  options?: CommandOptions,
): CommandResult {
  const item = find(id);
  if (!item) return fail('missing');
  if (item.locked) return fail('locked');
  const result = Point.safeParse({ x: Math.round(position.x), y: Math.round(position.y) });
  if (!result.success) return fail('invalid');
  execute(
    'moveFurniture',
    (draft) => {
      const item = draft.furniture[id];
      if (item) {
        item.position.x = result.data.x;
        item.position.y = result.data.y;
      }
    },
    options,
  );
  return { ok: true, id };
}
type Changes = Partial<
  Pick<Furniture, 'widthMm' | 'depthMm' | 'heightMm' | 'rotationDeg' | 'name' | 'product'>
>;
const geometryKeys = ['widthMm', 'depthMm', 'heightMm', 'rotationDeg'] as const;
const keys = [...geometryKeys, 'name', 'product'] as const;
export function updateFurniture(
  id: string,
  changes: Changes,
  options?: CommandOptions,
): CommandResult {
  const item = find(id);
  if (!item) return fail('missing');
  if (Object.keys(changes).some((key) => !keys.some((field) => field === key)))
    return fail('invalid');
  if (item.locked && geometryKeys.some((key) => key in changes && changes[key] !== item[key]))
    return fail('locked');
  const candidate = { ...item, ...changes };
  candidate.rotationDeg = normalizeDeg(candidate.rotationDeg);
  const result = Furniture.safeParse(candidate);
  if (!result.success) return fail('invalid');
  const value = result.data;
  execute(
    'updateFurniture',
    (draft) => {
      const target = draft.furniture[id];
      if (!target) return;
      for (const key of geometryKeys) target[key] = value[key];
      target.name = value.name;
      if ('product' in changes) {
        if (!value.product) delete target.product;
        else if (JSON.stringify(value.product) !== JSON.stringify(item.product))
          target.product = value.product;
      }
    },
    options,
  );
  return { ok: true, id };
}
export function deleteFurniture(id: string): CommandResult {
  const item = find(id);
  if (!item) return fail('missing');
  if (item.locked) return fail('locked');
  execute('deleteFurniture', (draft) => {
    delete draft.furniture[id];
  });
  return { ok: true, id };
}

function setFurnitureFlag(id: string, field: 'locked' | 'hidden', value: boolean): CommandResult {
  const item = find(id);
  if (!item) return fail('missing');
  if ((item[field] ?? false) === value) return { ok: true, id };
  execute(field === 'locked' ? 'setFurnitureLocked' : 'setFurnitureHidden', (draft) => {
    const target = draft.furniture[id];
    if (target) target[field] = value;
  });
  return { ok: true, id };
}

export const setFurnitureLocked = (id: string, locked: boolean) =>
  setFurnitureFlag(id, 'locked', locked);
export const setFurnitureHidden = (id: string, hidden: boolean) =>
  setFurnitureFlag(id, 'hidden', hidden);
