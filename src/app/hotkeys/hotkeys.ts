import type { Furniture } from '@/domain';
import {
  commandMessages,
  deleteFurniture,
  deleteCeilingZones,
  deleteUnderlay,
  deleteRoom,
  duplicateFurniture,
  duplicateSelection,
  moveSelection,
  deleteSelection,
  getDocument,
  moveFurniture,
  redo,
  undo,
  updateFurniture,
  useTransientStore,
  type CommandResult,
} from '@/state';
export const modeShortcuts = [
  ['build', '1', 'Будівництво', ['Digit1']],
  ['furnish', '2', 'Облаштування', ['Digit2']],
  ['ceiling', '3', 'Стеля', ['Digit3']],
] as const;
export const shortcuts = [
  ...modeShortcuts,
  ['select', 'V', 'Вибір', ['KeyV']],
  ['next-level', 'PgUp', 'Поверх вище', ['PageUp']],
  ['previous-level', 'PgDn', 'Поверх нижче', ['PageDown']],
  ['palette', 'Ctrl / ⌘ K', 'Палітра команд', ['+KeyK']],
  ['keys', '?', 'Гарячі клавіші', ['^Slash']],
  ['measure', 'M', 'Лінійка', ['KeyM']],
  ['wall', 'W', 'Стіна', ['KeyW']],
  ['door', 'D', 'Двері', ['KeyD']],
  ['window', 'N', 'Вікно', ['KeyN']],
  ['passage', 'P', 'Проріз', ['KeyP']],
  ['underlay', 'U', 'Підкладка', ['KeyU']],
  ['catalog', 'C', 'Каталог', ['KeyC']],
  ['ceiling-zone', 'Z', 'Зона стелі', ['KeyZ']],
  ['fixture', 'L', 'Світильник', ['KeyL']],
  ['undo', 'Ctrl / ⌘ Z', 'Скасувати дію', ['+KeyZ']],
  ['redo', 'Ctrl / ⌘ Shift Z, Ctrl Y', 'Повторити дію', ['+^KeyZ', '+KeyY']],
  ['delete', 'Delete, Backspace', 'Видалити', ['Delete', 'Backspace']],
  ['duplicate', 'Ctrl / ⌘ D', 'Дублювати', ['+KeyD']],
  ['rotate', 'R', 'Повернути предмет на 15° / Кімната', ['KeyR']],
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
      !(
        e.target.matches('input[type=checkbox],select') &&
        (e.metaKey || e.ctrlKey) &&
        ['KeyZ', 'KeyY'].includes(e.code)
      ) &&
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
export function activateMode(mode: (typeof modeShortcuts)[number][0]) {
  const ui = useTransientStore.getState();
  if (ui.mode !== mode) {
    ui.setMode(mode);
    ui.notify('');
  }
}
type Tool = Parameters<ReturnType<typeof useTransientStore.getState>['setTool']>[0];
export function activateTool(tool: Tool) {
  const ui = useTransientStore.getState();
  if (ui.viewMode === '3d' && tool !== 'select') ui.setViewMode('2d');
  ui.setTool(tool);
  ui.notify('');
}
// The canvas handles groups in capture phase. Reject partial edits before it runs.
export function guardSelection(e: KeyboardEvent) {
  const { selection, activeLevelId, mode, tool } = useTransientStore.getState();
  if (selection.length < 2 || tool !== 'select') return;
  const action = matchKey(e);
  if (action === 'duplicate' || action === 'move' || action === 'delete') {
    const doc = getDocument();
    if (selection.every((id) => doc.furniture[id]?.levelId === activeLevelId)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (action === 'duplicate') report(duplicateSelection());
      else if (action === 'delete') report(deleteSelection());
      else {
        const step = e.shiftKey ? 100 : 10;
        report(
          moveSelection({
            x: e.code === 'ArrowLeft' ? -step : e.code === 'ArrowRight' ? step : 0,
            y: e.code === 'ArrowUp' ? -step : e.code === 'ArrowDown' ? step : 0,
          }),
        );
      }
      return;
    }
  }
  if (action !== 'rotate' && action !== 'delete') return;
  const doc = getDocument();
  if (
    action === 'rotate' &&
    selection.every((id) => {
      const f = doc.furniture[id];
      return (
        f &&
        !f.hidden &&
        !f.locked &&
        f.levelId === activeLevelId &&
        (mode !== 'ceiling' || f.mount === 'ceiling')
      );
    })
  )
    return;
  if (
    action === 'delete' &&
    (selection.every((id) => doc.walls[id]) || selection.every((id) => doc.openings[id]))
  )
    return;
  e.preventDefault();
  e.stopImmediatePropagation();
  useTransientStore.getState().notify('Виберіть сумісні об’єкти для цієї дії.');
}
export function handleKey(e: KeyboardEvent) {
  const action = matchKey(e);
  if (
    !action ||
    action === 'palette' ||
    action === 'keys' ||
    action === 'underlay' ||
    action === 'catalog' ||
    action === 'fixture'
  )
    return;
  const ui = useTransientStore.getState();
  if (ui.selection.length > 1 && ['delete', 'rotate', 'move', 'duplicate'].includes(action)) return;
  const [id] = ui.selection;
  const item = id ? getDocument().furniture[id] : undefined;
  if (action === 'move' && e.target instanceof Element && e.target.closest('[role=separator]'))
    return;
  if (action === 'rotate' && !item && ui.mode === 'build') {
    e.preventDefault();
    activateTool('room');
    return;
  }
  if (!item && ['rotate', 'move', 'duplicate'].includes(action)) return;
  e.preventDefault();
  switch (action) {
    case 'wall':
    case 'door':
    case 'window':
    case 'passage':
      if (ui.mode === 'build') activateTool(action);
      break;
    case 'ceiling-zone':
      if (ui.mode === 'ceiling') activateTool(action);
      break;
    case 'measure':
      activateTool('measure');
      break;
    case 'build':
    case 'furnish':
    case 'ceiling':
      activateMode(action);
      break;
    case 'next-level':
    case 'previous-level': {
      const levels = Object.values(getDocument().levels).sort((a, b) => a.order - b.order);
      const index = levels.findIndex((level) => level.id === ui.activeLevelId);
      const target = levels[index + (action === 'next-level' ? 1 : -1)];
      if (target) ui.setActiveLevelId(target.id);
      break;
    }
    case 'undo':
      undo();
      break;
    case 'redo':
      redo();
      break;
    case 'cancel':
    case 'select':
      if (action === 'cancel') ui.clearSelection();
      ui.setTool('select');
      ui.notify('');
      break;
    case 'delete':
      if (!id) break;
      if (item) report(deleteFurniture(id));
      else if (getDocument().rooms[id]) report(deleteRoom(id));
      else if (getDocument().ceilingZones[id]) report(deleteCeilingZones([id]));
      else if (getDocument().underlays[id]) {
        if (getDocument().underlays[id]?.locked) ui.notify(commandMessages.locked);
        else report(deleteUnderlay(id));
      }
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

export type CatalogBounds = Pick<Furniture, 'widthMm' | 'depthMm' | 'heightMm'>;
export function openCatalog(bounds?: CatalogBounds) {
  window.dispatchEvent(new CustomEvent('open-catalog', { detail: bounds }));
}
