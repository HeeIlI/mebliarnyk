import type { Patch } from 'immer';

const LIMIT = 200;
const MERGE_MS = 600;
type Entry = {
  label: string;
  patches: Patch[];
  inversePatches: Patch[];
  mergeKey?: string;
  time: number;
};
type History = { past: Entry[]; future: Entry[] };
export function createHistory(): History {
  return { past: [], future: [] };
}
export function historyStatus({ past, future }: History) {
  return { canUndo: past.length > 0, canRedo: future.length > 0 };
}
export function record({ past, future }: History, entry: Entry) {
  const previous = past.at(-1);
  if (
    entry.mergeKey &&
    future.length === 0 &&
    previous?.mergeKey === entry.mergeKey &&
    entry.time >= previous.time &&
    entry.time - previous.time < MERGE_MS
  ) {
    previous.time = entry.time;
    previous.patches.push(...entry.patches);
    previous.inversePatches.unshift(...entry.inversePatches);
  } else {
    past.push(entry);
    if (past.length > LIMIT) past.shift();
  }
  future.length = 0;
}
export function step({ past, future }: History, direction: 'undo' | 'redo') {
  const undo = direction === 'undo';
  const entry = (undo ? past : future).pop();
  if (entry) {
    (undo ? future : past).push(entry);
    entry.mergeKey = undefined;
    return { label: entry.label, patches: undo ? entry.inversePatches : entry.patches };
  }
}
