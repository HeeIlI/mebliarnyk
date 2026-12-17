import {
  defaultLevel,
  EntityId,
  parseProjectDocument,
  SUPPORTED_SCHEMA_VERSION,
  type ProjectDocument,
} from '@/domain';
import * as z from 'zod';

export type ImportResult = { ok: true; value: ProjectDocument } | { ok: false; error: string };
export const NEWER = 'Файл створено новішою версією Меблярника';
export const failure = (error: string): ImportResult => ({ ok: false, error });

export function explain(issue: z.core.$ZodIssue | undefined, root = '') {
  if (!issue) return 'Не вдалося перевірити дані';
  const path = [root, ...issue.path].filter((part) => part !== '').join('.') || 'Файл';
  let reason = 'неприпустиме або відсутнє значення';
  switch (issue.code) {
    case 'invalid_type':
      if (issue.expected === 'int') reason = 'має бути цілим числом';
      break;
    case 'unrecognized_keys':
      reason = 'зайві поля (' + issue.keys.slice(0, 3).join(', ').slice(0, 120) + ')';
      break;
    case 'too_small':
      reason = 'замале значення або порожнє поле';
      break;
    case 'too_big':
      reason = 'перевищено межу ' + String(issue.maximum);
      break;
    case 'custom':
      if (/[а-яіїє]/i.test(issue.message)) reason = issue.message;
      break;
  }
  return path + ': ' + reason;
}

// Each migration advances the schema version by one before final validation.
const absent = z.never().optional();
const legacy = z.looseObject({
  schemaVersion: z.literal(0),
  id: EntityId,
  familyId: absent,
  variantName: absent,
  levels: absent,
  ceilingZones: absent,
  underlays: absent,
  nodes: z.record(EntityId, z.looseObject({ levelId: absent })),
  walls: z.record(
    EntityId,
    z.looseObject({
      levelId: absent,
      kind: absent,
      heightMm: z.number().int().positive(),
    }),
  ),
  rooms: z.record(EntityId, z.looseObject({ levelId: absent })),
  openings: z.record(
    EntityId,
    z.looseObject({
      kind: z.enum(['door', 'window']),
      door: absent,
      window: absent,
    }),
  ),
  furniture: z.record(
    EntityId,
    z.looseObject({
      levelId: absent,
      categoryId: absent,
      elevationMm: absent,
      mount: absent,
      kind: z.enum(['bed', 'sofa', 'table', 'wardrobe', 'chair', 'custom']),
    }),
  ),
});

function mapValues<T, U>(record: Record<string, T>, map: (entry: T) => U): Record<string, U> {
  return Object.fromEntries(Object.entries(record).map(([id, entry]) => [id, map(entry)]));
}

type MigrationStep = (raw: unknown) => { ok: true; value: unknown } | { ok: false; error: string };
const steps: readonly MigrationStep[] = [
  (raw) => {
    const parsed = legacy.safeParse(raw);
    if (!parsed.success) return { ok: false, error: explain(parsed.error.issues[0], 'document') };
    const doc = parsed.data;
    const wallHeights = Object.values(doc.walls).map(({ heightMm }) => heightMm);
    const level = defaultLevel(doc.id, wallHeights.length ? Math.max(...wallHeights) : undefined);
    const levelId = level.id;
    return {
      ok: true,
      value: {
        ...doc,
        schemaVersion: 1,
        familyId: doc.id,
        levels: { [levelId]: level },
        nodes: mapValues(doc.nodes, (node) => ({ ...node, levelId })),
        walls: mapValues(doc.walls, (wall) => ({ ...wall, levelId, kind: 'wall' })),
        rooms: mapValues(doc.rooms, (room) => ({ ...room, levelId })),
        openings: mapValues(doc.openings, (opening) =>
          opening.kind === 'door'
            ? { ...opening, door: { leaf: 'single', hinge: 'start', opensTo: 'pos' } }
            : { ...opening, window: { type: 'casement', sections: 1 } },
        ),
        furniture: mapValues(doc.furniture, ({ kind, ...item }) => ({
          ...item,
          levelId,
          categoryId: kind,
          elevationMm: 0,
          mount: 'floor',
        })),
        ceilingZones: {},
        underlays: {},
      },
    };
  },
];
export function migrate(raw: unknown): ImportResult {
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('schemaVersion' in raw) ||
    typeof raw.schemaVersion !== 'number' ||
    !Number.isSafeInteger(raw.schemaVersion) ||
    raw.schemaVersion < 0
  )
    return failure('document.schemaVersion: неправильна версія');
  if (raw.schemaVersion > SUPPORTED_SCHEMA_VERSION) return failure(NEWER);
  let current = raw as unknown;
  for (let v = raw.schemaVersion; v < SUPPORTED_SCHEMA_VERSION; v++) {
    const step = steps[v];
    if (!step) return failure('Немає переходу з версії ' + v);
    const result = step(current);
    if (!result.ok) return result;
    current = result.value;
  }
  const result = parseProjectDocument(current);
  return result.ok ? result : failure(explain(result.issues[0], 'document'));
}
