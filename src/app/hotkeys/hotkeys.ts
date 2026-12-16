import {
  commandMessages,
  deleteFurniture,
  deleteRoom,
  duplicateFurniture,
  getDocument,
  moveFurniture,
  redo,
  undo,
  updateFurniture,
  useTransientStore,
  type CommandResult,
} from '@/state';
export const shortcuts = [
  ['undo', 'Ctrl / ⌘ Z', 'Скасувати дію', ['+KeyZ']],
  ['redo', 'Ctrl / ⌘ Shift Z, Ctrl Y', 'Повторити дію', ['+^KeyZ', '+KeyY']],
  ['delete', 'Delete, Backspace', 'Видалити', ['Delete', 'Backspace']],
  ['duplicate', 'Ctrl / ⌘ D', 'Дублювати', ['+KeyD']],
  ['rotate', 'R', 'Повернути на 15°', ['KeyR']],
  [
    'move',
    '← ↑ ↓ →',
    'Зсунути на 1 см, з Shift на 10 см',
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
  ],
  ['cancel', 'Esc', 'Скасувати або зняти виділення', ['Escape']],
] as const;
export function matchKey(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.altKey ||
    e.isComposing ||
    document.querySelector('dialog[open]') ||
    (e.target instanceof Element &&
      e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])'))
  )
    return;
  const key =
    (e.ctrlKey || e.metaKey ? '+' : '') +
    (e.shiftKey && !e.code.startsWith('Arrow') ? '^' : '') +
    e.code;
  const action = shortcuts.find(([, , , codes]) => codes.some((c) => c === key))?.[0];
  return !e.repeat || action === 'move' ? action : undefined;
}
export function report(result: CommandResult) {
  if (!result.ok) useTransientStore.getState().notify(commandMessages[result.reason]);
}
export function handleKey(e: KeyboardEvent) {
  const action = matchKey(e);
  if (!action) return;
  const ui = useTransientStore.getState();
  const [id] = ui.selection;
  const item = id ? getDocument().furniture[id] : undefined;
  if (action === 'move' && e.target instanceof Element && e.target.closest('[role=separator]'))
    return;
  if (!item && ['rotate', 'move', 'duplicate'].includes(action)) return;
  e.preventDefault();
  switch (action) {
    case 'undo':
      undo();
      break;
    case 'redo':
      redo();
      break;
    case 'cancel':
      ui.clearSelection();
      ui.setTool('select');
      ui.notify('');
      break;
    case 'delete':
      if (id) report(item ? deleteFurniture(id) : deleteRoom(id));
      break;
    case 'duplicate':
      if (item) report(duplicateFurniture(item.id));
      break;
    case 'rotate':
      if (item) report(updateFurniture(item.id, { rotationDeg: item.rotationDeg + 15 }));
      break;
    case 'move':
      if (item) {
        const step = e.shiftKey ? 100 : 10;
        const x =
          item.position.x + (e.code === 'ArrowRight' ? step : e.code === 'ArrowLeft' ? -step : 0);
        const y =
          item.position.y + (e.code === 'ArrowDown' ? step : e.code === 'ArrowUp' ? -step : 0);
        report(moveFurniture(item.id, { x, y }, { mergeKey: 'nudge:' + item.id }));
      }
  }
}
