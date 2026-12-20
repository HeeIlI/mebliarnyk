import { beforeEach, expect, it, vi } from 'vitest';
import { createEmptyProject, ProjectDocument } from '@/domain';
import apartment from '../../fixtures/v1/apartment-2-levels.json';
import {
  addLevel,
  createTabs,
  deleteFurniture,
  getDocument,
  redo,
  renameProject,
  replaceDocument,
  undo,
  useDocumentStore,
  useTransientStore,
} from './index';

const state = useDocumentStore.getState;
const ui = useTransientStore.getState;
const saved = () => Promise.resolve(true);

beforeEach(() => {
  replaceDocument(createEmptyProject('Дім'));
});

it('keeps undo, redo, active level and view independent across three tabs', async () => {
  const tabs = createTabs(saved);
  const first = tabs.getState().activeTabId;
  const level = addLevel({});
  if (!level.ok) throw new Error(level.reason);
  ui().setActiveLevelId(level.id);
  const view = { scale: 0.4, viewCenter: { x: 400, y: 700 }, camera: 'top' as const };
  useTransientStore.setState(view);
  renameProject('Квартира');
  const original = getDocument();
  const epoch = state().epoch;
  await tabs.newTab();
  expect(state()).toMatchObject({ epoch: epoch + 1, canUndo: false, canRedo: false });
  expect(ui().scale).toBe(useTransientStore.getInitialState().scale);
  const second = tabs.getState().activeTabId;
  renameProject('Дача');
  undo();
  await tabs.newTab();
  renameProject('Студія');
  await tabs.switchTab(first);
  expect(getDocument()).toEqual(original);
  expect(ui()).toMatchObject({ ...view, activeLevelId: level.id });
  expect(state()).toMatchObject({ canUndo: true, canRedo: false });
  undo();
  expect(getDocument().name).toBe('Дім');
  await tabs.switchTab(second);
  expect(state()).toMatchObject({ canUndo: false, canRedo: true });
  redo();
  expect(getDocument().name).toBe('Дача');
  await tabs.switchTab(first);
  redo();
  expect(getDocument().name).toBe('Квартира');
});

it('duplicates the active document as an independent variant in the same family', async () => {
  const tabs = createTabs(saved);
  const first = tabs.getState().activeTabId;
  renameProject('Оселя');
  const original = getDocument();
  expect((await tabs.duplicateAsVariant('Світлий')).ok).toBe(true);
  expect(getDocument().id).not.toBe(original.id);
  expect(getDocument()).toMatchObject({
    familyId: original.familyId,
    variantName: 'Світлий',
    levels: original.levels,
  });
  expect(state().canUndo).toBe(false);
  renameProject('Зміна');
  await tabs.switchTab(first);
  expect(getDocument()).toEqual(original);
  expect((await tabs.duplicateAsVariant('')).ok).toBe(false);
  expect(tabs.getState().tabs).toHaveLength(2);
  expect(state().canUndo).toBe(true);
});

it('deletes a bed in a variant without changing the original or its history', async () => {
  const original = ProjectDocument.parse(apartment);
  replaceDocument(original);
  const writes: ProjectDocument[] = [];
  const tabs = createTabs(() => {
    writes.push(getDocument());
    return saved();
  });
  const first = tabs.getState().activeTabId;
  await tabs.duplicateAsVariant('Без ліжка');
  const copy = tabs.getState().activeTabId;
  expect(deleteFurniture('item-8').ok).toBe(true);
  const edited = getDocument();
  expect(edited.furniture['item-8']).toBeUndefined();
  await tabs.switchTab(first);
  expect(writes).toEqual([original, edited]);
  expect(getDocument()).toEqual(original);
  expect(undo().ok).toBe(false);
  await tabs.switchTab(copy);
  expect(getDocument()).toEqual(edited);
  expect(undo().ok).toBe(true);
  expect(getDocument().furniture).toEqual(original.furniture);
});

it('waits for the latest write, blocks overlapping actions and keeps edits on failure', async () => {
  let finish = () => {};
  const pending = new Promise<boolean>((resolve) => {
    finish = () => resolve(false);
  });
  const flush = vi.fn(saved);
  const tabs = createTabs(flush);
  const first = tabs.getState().activeTabId;
  await tabs.newTab();
  const second = tabs.getState().activeTabId;
  renameProject('Зміни');
  const before = tabs.getState();
  flush.mockReturnValueOnce(pending);
  const closing = tabs.closeTab(second);
  expect(tabs.getState()).toBe(before);
  expect((await tabs.newTab()).ok).toBe(false);
  finish();
  expect(await closing).toEqual({ ok: false, reason: 'saveFailed' });
  expect(tabs.getState()).toBe(before);
  flush.mockRejectedValueOnce(new Error('quota'));
  expect((await tabs.switchTab(first)).ok).toBe(false);
  expect(getDocument().name).toBe('Зміни');
  expect(state().canUndo).toBe(true);
  expect((await tabs.closeTab(second)).ok).toBe(true);
  expect(tabs.getState().activeTabId).toBe(first);
  expect(tabs.getState().tabs).toHaveLength(1);
});

it('does not discard edits made while a flush is in progress', async () => {
  const tabs = createTabs(saved);
  const first = tabs.getState().activeTabId;
  await tabs.newTab();
  const switching = tabs.switchTab(first);
  renameProject('Пізня зміна');
  expect((await switching).ok).toBe(false);
  expect(getDocument().name).toBe('Пізня зміна');
});

it('limits open tabs to twelve, supports reordering and rejects unknown tabs', async () => {
  const tabs = createTabs(saved);
  const first = tabs.getState().activeTabId;
  for (let i = 1; i < 12; i++) expect((await tabs.newTab()).ok).toBe(true);
  expect(await tabs.newTab()).toEqual({ ok: false, reason: 'tabLimit' });
  expect((await tabs.switchTab('missing')).ok).toBe(false);
  expect(tabs.moveTab(first, 4).ok).toBe(true);
  expect(tabs.getState().tabs[4]?.tabId).toBe(first);
  const current = state();
  expect((await tabs.closeTab(first)).ok).toBe(true);
  expect(state()).toBe(current);
  expect(tabs.getState().tabs).toHaveLength(11);
});

it('opens a saved project only once, preserves edits and rejects mismatched data', async () => {
  const project = createEmptyProject('Збережений');
  const load = vi.fn(() => Promise.resolve(project));
  const tabs = createTabs(saved, load);
  const first = tabs.getState().activeTabId;
  expect((await tabs.openProject(project.id)).ok).toBe(true);
  renameProject('Нова назва');
  await tabs.switchTab(first);
  await tabs.openProject(project.id);
  expect(load).toHaveBeenCalledTimes(1);
  expect(getDocument().name).toBe('Нова назва');
  expect((await tabs.openProject('missing')).ok).toBe(false);
  expect(tabs.getState().tabs).toHaveLength(2);
  expect(state().canUndo).toBe(true);
});

it('replaces the last closed tab with a blank one only after a successful flush', async () => {
  const flush = vi.fn(saved).mockResolvedValueOnce(false);
  const tabs = createTabs(flush);
  const first = tabs.getState().activeTabId;
  const doc = getDocument();
  await tabs.closeTab(first);
  expect(getDocument()).toBe(doc);
  await tabs.closeTab(first);
  expect(tabs.getState().tabs).toHaveLength(1);
  expect(tabs.getState().activeTabId).not.toBe(first);
  expect(getDocument().id).not.toBe(doc.id);
});

it('hydrates ordered documents, keeps the active document and starts with clean histories', async () => {
  const first = createEmptyProject('Перший');
  const original = getDocument();
  const tabs = createTabs(saved, undefined, [first, original]);
  expect(tabs.getState().tabs.map((t) => t.projectId)).toEqual([first.id, original.id]);
  expect(getDocument()).toBe(original);
  await tabs.openProject(first.id);
  expect(getDocument()).toEqual(first);
  expect(state().canUndo).toBe(false);
  expect(tabs.document(tabs.getState().activeTabId)).toEqual(first);
});

it('validates variant names and restores them with undo', () => {
  const tabs = createTabs(saved);
  expect(tabs.renameVariant('   ').ok).toBe(false);
  expect(tabs.renameVariant('  Перший  ').ok).toBe(true);
  expect(getDocument().variantName).toBe('Перший');
  undo();
  expect(getDocument().variantName).toBeUndefined();
});
