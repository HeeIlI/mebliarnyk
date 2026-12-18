import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { createEmptyProject, parseProjectDocument } from '@/domain';
import {
  getDocument,
  useDocumentStore,
  useTransientStore,
  execute,
  undo,
  redo,
  onCommit,
  replaceDocument,
  addFurniture,
  deleteFurniture,
  duplicateFurniture,
  updateFurniture,
  moveFurniture,
  setFurnitureLocked,
  setFurnitureHidden,
  addRoom,
  deleteRoom,
  renameRoom,
  renameProject,
} from './index';
const sofa = {
  get levelId() {
    return Object.keys(getDocument().levels)[0] ?? '';
  },
  mount: 'floor' as const,
  elevationMm: 0,
  categoryId: 'sofa' as const,
  name: 'Диван',
  widthMm: 2000,
  heightMm: 850,
  depthMm: 900,
  position: { x: 1234, y: 1000 },
  rotationDeg: 60,
};
const rect = { x: 0, y: 0, widthMm: 3600, depthMm: 4200 };
const state = useDocumentStore.getState,
  ui = useTransientStore.getState;
const idOf = (result: ReturnType<typeof addRoom>) => {
  if (!result.ok) throw new Error(result.reason);
  return result.id;
};
beforeEach(() => {
  replaceDocument(createEmptyProject('Дім'));
});
afterEach(() => {
  vi.useRealTimers();
});
describe('document history', () => {
  it('notifies once for changes and ignores no-ops', () => {
    const watch = vi.fn();
    const dispose = onCommit(watch);
    const initial = state().version;
    undo();
    redo();
    execute('noop', () => {});
    expect(state().canUndo).toBe(false);
    const before = getDocument();
    renameProject('Квартира');
    undo();
    expect(getDocument().name).toBe(before.name);
    redo();
    expect(getDocument().name).toBe('Квартира');
    replaceDocument(before);
    dispose();
    expect(state().canUndo || state().canRedo).toBe(false);
    ['execute', 'undo', 'redo', 'replace'].forEach((kind, index) => {
      expect(watch).toHaveBeenNthCalledWith(
        index + 1,
        expect.objectContaining({ kind, version: initial + index + 1 }),
      );
    });
    renameProject('Хата');
    expect(watch).toHaveBeenCalledTimes(4);
  });
  it('timestamps never rewind via patches, and new changes clear redo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    renameProject('Дача');
    vi.advanceTimersByTime(100);
    undo();
    expect(getDocument().updatedAt).toBe(new Date(100).toISOString());
    vi.advanceTimersByTime(100);
    redo();
    expect(getDocument().updatedAt).toBe(new Date(200).toISOString());
    undo();
    renameProject('Дім 2');
    expect(state().canRedo).toBe(false);
  });
  it('caps history at 200 entries', () => {
    for (let i = 0; i <= 200; i++) renameProject(String(i));
    for (let i = 0; i <= 200; i++) undo();
    expect(getDocument().name).toBe('0');
  });
  it('coalesces nudges within 600ms only, in inverse order', () => {
    vi.useFakeTimers();
    const id = idOf(addFurniture(sofa));
    const nudge = (x: number) => moveFurniture(id, { x, y: 0 }, { mergeKey: 'nudge:' + id });
    nudge(5);
    vi.advanceTimersByTime(599);
    nudge(12);
    vi.advanceTimersByTime(600);
    nudge(24);
    undo();
    expect(getDocument().furniture[id]?.position.x).toBe(12);
    undo();
    expect(getDocument().furniture[id]?.position).toEqual(sofa.position);
    redo();
    expect(getDocument().furniture[id]?.position.x).toBe(12);
  });
  it('refuses invalid replacements without losing history', () => {
    renameProject('Робота');
    expect(replaceDocument({ ...getDocument(), name: '' }).ok).toBe(false);
    expect(state().canUndo).toBe(true);
    expect(getDocument().name).toBe('Робота');
  });
});
describe('room commands', () => {
  it('allows touching and rejects overlapping and too small rooms', () => {
    const id = idOf(addRoom(rect));
    expect(Object.keys(getDocument().walls)).toHaveLength(4);
    expect(addRoom({ ...rect, x: 2000 }).ok).toBe(false);
    expect(addRoom({ ...rect, x: -1000, widthMm: 499 }).ok).toBe(false);
    expect(addRoom({ ...rect, x: 999999 }).ok).toBe(false);
    expect(addRoom({ ...rect, x: 3600 }).ok).toBe(true);
    undo();
    expect(Object.keys(getDocument().rooms)).toEqual([id]);
    undo();
    expect(getDocument().walls).toEqual({});
  });
  it('renames and deletes atomically, including orphaned nodes and openings', () => {
    const id = idOf(addRoom(rect));
    const name = getDocument().rooms[id]?.name;
    renameRoom(id, 'Кухня');
    expect(getDocument().rooms[id]?.name).toBe('Кухня');
    undo();
    expect(getDocument().rooms[id]?.name).toBe(name);
    const wallId = Object.keys(getDocument().walls)[0] ?? '';
    const door = {
      id: 'd',
      wallId,
      kind: 'door' as const,
      door: { leaf: 'single', hinge: 'start', opensTo: 'pos' } as const,
      widthMm: 800,
      heightMm: 2000,
      offsetMm: 0,
      sillMm: 0,
    };
    replaceDocument({ ...getDocument(), openings: { d: door } });
    ui().select([id]);
    deleteRoom(id);
    expect(ui().selection).toEqual([]);
    expect(getDocument()).toMatchObject({ nodes: {}, walls: {}, rooms: {}, openings: {} });
    for (const table of ['nodes', 'walls', 'rooms', 'openings'] as const)
      expect(getDocument()[table]).toEqual({});
    expect(parseProjectDocument(getDocument()).ok).toBe(true);
    undo();
    expect(getDocument().openings.d).toEqual(door);
    expect(parseProjectDocument(getDocument()).ok).toBe(true);
  });
  it('preserves shared imported topology', () => {
    const id = idOf(addRoom(rect));
    const room = getDocument().rooms[id];
    if (!room) throw new Error();
    expect(
      replaceDocument({
        ...getDocument(),
        rooms: { [id]: room, sibling: { ...room, id: 'sibling' } },
      }).ok,
    ).toBe(true);
    deleteRoom(id);
    expect(parseProjectDocument(getDocument()).ok).toBe(true);
  });
});
describe('furniture commands', () => {
  it('records furniture locks and visibility separately and blocks geometry changes while locked', () => {
    const id = idOf(addFurniture(sofa));
    const version = state().version;
    expect(setFurnitureLocked(id, false)).toEqual({ ok: true, id });
    expect(state().version).toBe(version);
    expect(setFurnitureLocked(id, true)).toEqual({ ok: true, id });
    expect(moveFurniture(id, { x: 2, y: 2 })).toEqual({ ok: false, reason: 'locked' });
    expect(updateFurniture(id, { rotationDeg: 90 })).toEqual({ ok: false, reason: 'locked' });
    expect(deleteFurniture(id)).toEqual({ ok: false, reason: 'locked' });
    expect(setFurnitureHidden(id, true)).toEqual({ ok: true, id });
    expect(getDocument().furniture[id]).toMatchObject({ locked: true, hidden: true });
    expect(ui().selection).toEqual([id]);
    undo();
    expect(getDocument().furniture[id]?.hidden).toBeFalsy();
    expect(getDocument().furniture[id]?.locked).toBe(true);
    undo();
    expect(getDocument().furniture[id]?.locked).toBeFalsy();
    redo();
    redo();
    expect(getDocument().furniture[id]).toMatchObject({ locked: true, hidden: true });
    expect(setFurnitureHidden('missing', true)).toEqual({ ok: false, reason: 'missing' });
  });
  it('updates dimensions, normalizes rotation, rounds position, one undo per drag', () => {
    const id = idOf(addFurniture(sofa));
    expect(ui().selection).toEqual([id]);
    updateFurniture(id, { widthMm: 1900, rotationDeg: -15 });
    expect(getDocument().furniture[id]).toMatchObject({ rotationDeg: 345, widthMm: 1900 });
    moveFurniture(id, { x: 1.2, y: -10.9 });
    expect(getDocument().furniture[id]?.position).toEqual({ x: 1, y: -11 });
    undo();
    expect(getDocument().furniture[id]?.position).toEqual(sofa.position);
    undo();
    expect(getDocument().furniture[id]).toEqual({ ...sofa, id });
    undo();
    expect(ui().selection).toEqual([]);
    expect(getDocument().furniture).toEqual({});
  });
  it('duplicates, deletes and restores', () => {
    const id = idOf(addFurniture(sofa));
    const copy = idOf(duplicateFurniture(id));
    expect(copy).not.toBe(id);
    expect(getDocument().furniture[copy]?.position).toEqual({ x: 1434, y: 1200 });
    expect(ui().selection).toEqual([copy]);
    deleteFurniture(copy);
    expect(ui().selection).toEqual([]);
    undo();
    expect(getDocument().furniture[copy]).toBeDefined();
    undo();
    expect(getDocument().furniture[copy]).toBeUndefined();
  });
  it('rejects unknown, invalid and nonfinite input without recording history', () => {
    const id = idOf(addFurniture(sofa));
    const before = state();
    for (const result of [
      addFurniture({ ...sofa, heightMm: 0 }),
      moveFurniture('unknown', sofa.position),
      moveFurniture(id, { x: NaN, y: 0 }),
      updateFurniture(id, { widthMm: 0 }),
      updateFurniture(id, { rotationDeg: Infinity }),
      deleteFurniture('constructor'),
      duplicateFurniture('x'),
      deleteRoom('x'),
      renameRoom('x', 'Кухня'),
      renameProject(' '),
    ])
      expect(result.ok).toBe(false);
    moveFurniture(id, sofa.position);
    updateFurniture(id, { widthMm: 2000 });
    expect(state()).toBe(before);
  });
  it('resets transient editing only on replacement', () => {
    const id = idOf(addFurniture(sofa));
    ui().setHover(id);
    ui().setTool('room');
    ui().setViewMode('3d');
    const epoch = state().epoch;
    replaceDocument(getDocument());
    expect(ui()).toMatchObject({ selection: [], hoverId: null, tool: 'select', viewMode: '3d' });
    expect(state().epoch).toBe(epoch + 1);
  });
});
