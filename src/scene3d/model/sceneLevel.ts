import type { ProjectDocument } from '@/domain';

const cache = new WeakMap<object, Map<string, object>>();
function scoped<T extends { levelId: string }>(
  entities: Record<string, T>,
  levelId: string,
  filter?: (item: T) => boolean,
) {
  const levels = cache.get(entities) ?? new Map<string, object>();
  const stored = levels.get(levelId);
  if (stored) return stored as Record<string, T>;
  const result = Object.fromEntries(
    Object.entries(entities).filter(
      ([, item]) => item.levelId === levelId && (!filter || filter(item)),
    ),
  );
  levels.set(levelId, result);
  cache.set(entities, levels);
  return result;
}
export function sceneLevelDocument(document: ProjectDocument, levelId: string | null) {
  if (!levelId) return document;
  return {
    ...document,
    walls: scoped(document.walls, levelId, (w) => w.kind !== 'separator'),
    nodes: scoped(document.nodes, levelId),
    rooms: scoped(document.rooms, levelId),
    furniture: scoped(document.furniture, levelId, (f) => !f.hidden),
  };
}
export function sceneLevelId(state: object) {
  return 'activeLevelId' in state && typeof state.activeLevelId === 'string'
    ? state.activeLevelId
    : null;
}
