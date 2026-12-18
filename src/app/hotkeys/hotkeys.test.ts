// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { matchKey } from './hotkeys';
const key = (code: string, opts: KeyboardEventInit = {}) =>
  new KeyboardEvent('keydown', { code, ...opts });
it('distinguishes platform shortcuts and ignores repeated destructive actions', () => {
  for (const mods of [{ metaKey: true }, { ctrlKey: true }]) {
    expect(matchKey(key('KeyZ', mods))).toBe('undo');
    expect(matchKey(key('KeyZ', { ...mods, shiftKey: true }))).toBe('redo');
    expect(matchKey(key('KeyD', mods))).toBe('duplicate');
    expect(matchKey(key('KeyD', { ...mods, repeat: true }))).toBeUndefined();
  }
  expect(matchKey(key('KeyY', { ctrlKey: true }))).toBe('redo');
  expect(matchKey(key('Delete', { repeat: true }))).toBeUndefined();
  expect(matchKey(key('ArrowUp', { repeat: true }))).toBe('move');
  expect(matchKey(key('KeyR', { ctrlKey: true }))).toBeUndefined();
  expect(matchKey(key('PageUp'))).toBe('next-level');
  expect(matchKey(key('PageDown'))).toBe('previous-level');
});
it('leaves form and editable keys alone', () => {
  for (const tag of ['input', 'textarea', 'select', 'div']) {
    const el = document.createElement(tag);
    el.setAttribute('contenteditable', 'true');
    el.addEventListener('keydown', (e) => expect(matchKey(e)).toBeUndefined());
    el.dispatchEvent(key('Backspace'));
  }
});
