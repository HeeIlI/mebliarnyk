import type { ProjectDocument } from '@/domain';

export function sceneLevelDocument(document: ProjectDocument, levelId: string | null) {
  if (!levelId) return document;
  const onLevel = <T extends object>(entities: Record<string, T>) =>
    Object.fromEntries(
      Object.entries(entities).filter(
        ([, entity]) => !('levelId' in entity) || entity.levelId === levelId,
      ),
    );
  const walls = Object.fromEntries(
    Object.entries(onLevel(document.walls)).filter(
      ([, wall]) => !('kind' in wall) || wall.kind !== 'separator',
    ),
  );
  return {
    ...document,
    walls,
    nodes: onLevel(document.nodes),
    rooms: onLevel(document.rooms),
    furniture: onLevel(document.furniture),
  };
}

export function sceneLevelId(state: object) {
  return 'activeLevelId' in state && typeof state.activeLevelId === 'string'
    ? state.activeLevelId
    : null;
}
