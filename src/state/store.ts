import { applyPatches, enablePatches, freeze, produceWithPatches, type Draft } from 'immer';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { createEmptyProject, parseProjectDocument, type ProjectDocument } from '@/domain';
import { clear, historyStatus, record, step } from './history';
import { reconcile } from './transient';
enablePatches();

export const commandMessages = {
  openingFit: 'Отвір не вміщується у стіну з урахуванням відступів.',
  openingOverlap: 'На цьому місці вже є інший отвір.',
  lastLevel: 'У проєкті має залишитися хоча б один поверх.',
  outsideRoom: 'Намалюйте зону в межах кімнати.',
  invalid: 'Перевірте назву, розміри й координати.',
  missing: 'Об’єкт не знайдено.',
  locked: 'Спочатку розблокуйте предмет.',
  tooSmall: 'Мінімальний розмір кімнати — 50 × 50 см.',
  overlap: 'Кімнати не можуть перекриватися.',
  limit: 'Досягнуто ліміту об’єктів у проєкті.',
  empty: 'Немає дій для повтору або скасування.',
};
export type CommandResult =
  { ok: true; id: string } | { ok: false; reason: keyof typeof commandMessages };
export function fail(reason: keyof typeof commandMessages): CommandResult {
  return { ok: false, reason };
}
export type CommandOptions = { mergeKey?: string };
type Commit = { kind: 'execute' | 'undo' | 'redo' | 'replace'; label: string; version: number };
const subscribers = new Set<(event: Commit) => void>();
export function onCommit(listener: (event: Commit) => void) {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}
const store = createStore(() => ({
  doc: freeze(createEmptyProject('Новий проєкт'), true),
  version: 0,
  epoch: 0,
  ...historyStatus(),
}));
type State = ReturnType<typeof store.getState>;
export const useDocumentStore = Object.assign(
  <T>(selector: (state: State) => T) => useStore(store, selector),
  { getState: store.getState, subscribe: store.subscribe },
);
export const getDocument = () => store.getState().doc;
reconcile(getDocument(), true);
function publish(kind: Commit['kind'], label: string, document: ProjectDocument): CommandResult {
  const replace = kind === 'replace';
  const doc = freeze(
    replace ? document : { ...document, updatedAt: new Date().toISOString() },
    true,
  );
  const { version: previous, epoch } = store.getState();
  const version = previous + 1;
  store.setState({ doc, version, epoch: replace ? epoch + 1 : epoch, ...historyStatus() });
  reconcile(doc, replace);
  for (const listener of subscribers) listener({ kind, label, version });
  return { ok: true, id: doc.id };
}
export function execute(
  label: string,
  recipe: (draft: Draft<ProjectDocument>) => void,
  options: CommandOptions = {},
): CommandResult {
  const [doc, patches, inversePatches] = produceWithPatches(getDocument(), recipe);
  if (!patches.length) return { ok: true, id: doc.id };
  record({ label, patches, inversePatches, time: Date.now(), mergeKey: options.mergeKey });
  return publish('execute', label, doc);
}
function apply(direction: 'undo' | 'redo') {
  const entry = step(direction);
  if (!entry) return fail('empty');
  return publish(direction, entry.label, applyPatches(getDocument(), entry.patches));
}
export const undo = () => apply('undo');
export const redo = () => apply('redo');
export function replaceDocument(input: ProjectDocument): CommandResult {
  const parsed = parseProjectDocument(input);
  if (!parsed.ok) return fail('invalid');
  clear();
  return publish('replace', 'replaceDocument', parsed.value);
}
