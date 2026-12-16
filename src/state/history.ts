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
const past: Entry[] = [];
const future: Entry[] = [];
export function clear() {
  past.length = 0;
  future.length = 0;
}
export function historyStatus() {
  return { canUndo: past.length > 0, canRedo: future.length > 0 };
}
export function record(entry: Entry) {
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
export function step(direction: 'undo' | 'redo') {
  const undo = direction === 'undo';
  const entry = (undo ? past : future).pop();
  if (entry) {
    (undo ? future : past).push(entry);
    entry.mergeKey = undefined;
    return { label: entry.label, patches: undo ? entry.inversePatches : entry.patches };
  }
}
