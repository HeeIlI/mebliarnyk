import { newId, Opening, MAX_OPENINGS, type ProjectDocument } from '@/domain';
import { clampOpening } from '@/geometry';
import { execute, fail, getDocument, type CommandOptions, type CommandResult } from '../../store';
type Input = Omit<Opening, 'id'>;
export function addOpeningRecipe(doc: ProjectDocument, input: Input): CommandResult {
  if (Object.keys(doc.openings).length >= MAX_OPENINGS) return fail('limit');
  const id = newId(),
    parsed = Opening.safeParse({ ...input, id });
  if (!parsed.success) return fail('invalid');
  const placement = clampOpening(doc, parsed.data);
  if (placement.reason) return fail(placement.reason);
  doc.openings[id] = { ...parsed.data, offsetMm: placement.offsetMm };
  return { ok: true, id };
}
export function addOpening(input: Input) {
  let result: CommandResult = fail('invalid');
  execute('addOpening', (draft) => {
    result = addOpeningRecipe(draft, input);
  });
  return result;
}
function change(id: string, patch: Partial<Input>, options?: CommandOptions): CommandResult {
  const doc = getDocument(),
    old = doc.openings[id];
  if (!old) return fail('missing');
  const parsed = Opening.safeParse({ ...old, ...patch, id });
  if (!parsed.success) return fail('invalid');
  const placement = clampOpening(doc, parsed.data, id);
  if (placement.reason) return fail(placement.reason);
  const next = { ...parsed.data, offsetMm: placement.offsetMm };
  if (JSON.stringify(old) !== JSON.stringify(next))
    execute(
      'updateOpening',
      (draft) => {
        draft.openings[id] = next;
      },
      options,
    );
  return { ok: true, id };
}
export function updateOpening(id: string, patch: Partial<Omit<Input, 'wallId'>>) {
  return change(id, patch);
}
export function moveOpening(
  id: string,
  input: { wallId?: string; offsetMm: number },
  options?: CommandOptions,
) {
  return change(id, input, options);
}
export function flipDoor(id: string, what: 'hinge' | 'side') {
  const door = getDocument().openings[id]?.door;
  if (!door) return fail('missing');
  return change(id, {
    door:
      what === 'hinge'
        ? { ...door, hinge: door.hinge === 'start' ? 'end' : 'start' }
        : { ...door, opensTo: door.opensTo === 'pos' ? 'neg' : 'pos' },
  });
}
export function deleteOpenings(ids: string[]) {
  if (ids.some((id) => !Object.hasOwn(getDocument().openings, id))) return fail('missing');
  return execute('deleteOpenings', (draft) => {
    for (const id of ids) delete draft.openings[id];
  });
}
