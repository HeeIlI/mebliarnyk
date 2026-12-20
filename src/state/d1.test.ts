import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEmptyProject, ProjectDocument } from '@/domain';
import apartment from '../../fixtures/v1/apartment-2-levels.json';
import { addLevelRecipe, deleteLevelRecipe } from './commands/structure/levels';
import {
  getDocument,
  onCommit,
  redo,
  replaceDocument,
  transaction,
  undo,
  useDocumentStore,
  useTransientStore,
} from './index';
import { createPreferences } from './prefs';

const ui = useTransientStore.getState;
const state = useDocumentStore.getState;
beforeEach(() => {
  replaceDocument(createEmptyProject('Дім'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('combines two recipes into one commit and one reversible step', () => {
  vi.useFakeTimers();
  replaceDocument(createEmptyProject('Дім'));
  const before = getDocument();
  const spy = vi.fn();
  const stop = onCommit(spy);
  try {
    const result = transaction('two levels', (run) => {
      run((d) => addLevelRecipe(d, { name: 'Другий' }));
      run((d) => addLevelRecipe(d, { name: 'Третій' }));
    });
    expect(result.ok).toBe(true);
    expect(spy).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ label: 'two levels' }));
    const after = getDocument();
    expect(Object.keys(after.levels)).toHaveLength(3);
    undo();
    expect(getDocument()).toEqual(before);
    expect(state().canUndo).toBe(false);
    redo();
    expect(getDocument()).toEqual(after);
  } finally {
    stop();
  }
});

it('aborts a rejected batch and preserves the redo stack on failure and no-op', () => {
  transaction('one', (run) => {
    run((d) => addLevelRecipe(d, {}));
  });
  undo();
  const before = state();
  const later = vi.fn();
  const result = transaction('bad', (run) => {
    run((d) => addLevelRecipe(d, {}));
    run((d) => deleteLevelRecipe(d, 'missing'));
    run(later);
  });
  expect(result).toEqual({ ok: false, reason: 'missing' });
  expect(later).not.toHaveBeenCalled();
  transaction('noop', (run) => {
    run(() => {});
  });
  expect(state()).toBe(before);
  expect(redo().ok).toBe(true);
});

it('prevents nested commits and restores the store after an exception', () => {
  const before = state();
  expect(() =>
    transaction('outer', (run) => {
      run((d) => addLevelRecipe(d, {}));
      undo();
    }),
  ).toThrow(/recipe/);
  expect(state()).toBe(before);
  expect(
    transaction('next', (run) => {
      run((d) => addLevelRecipe(d, {}));
    }).ok,
  ).toBe(true);
  expect(state().canUndo).toBe(true);
});

it('excludes locked, hidden and other-level furniture from selectAll', () => {
  const doc = ProjectDocument.parse(apartment);
  const first = Object.values(doc.levels).find((level) => level.order === 0);
  const items = Object.values(doc.furniture).filter((item) => item.levelId === first?.id);
  const [hidden, locked] = items;
  if (!hidden || !locked) throw Error('Expected two items');
  hidden.hidden = true;
  locked.locked = true;
  replaceDocument(doc);
  ui().selectAll('furniture');
  expect(ui().selection.length).toBeGreaterThan(0);
  expect(ui().selection).toEqual(items.filter((i) => !i.hidden && !i.locked).map((i) => i.id));
});

it('selects by type on the active level, including indirectly owned objects', () => {
  const doc = ProjectDocument.parse(apartment);
  replaceDocument(doc);
  const level = ui().activeLevelId;
  ui().selectAll('opening');
  const openings = Object.values(doc.openings).filter(
    (o) => doc.walls[o.wallId]?.levelId === level,
  );
  expect(openings.length).toBeGreaterThan(0);
  expect(ui().selection).toEqual(openings.map((o) => o.id));
  ui().selectAll();
  const all = ui().selection;
  for (const item of [
    ...Object.values(doc.walls),
    ...Object.values(doc.nodes),
    ...Object.values(doc.rooms),
  ]) {
    expect(all.includes(item.id)).toBe(item.levelId === level);
  }
  for (const zone of Object.values(doc.ceilingZones))
    expect(all.includes(zone.id)).toBe(doc.rooms[zone.roomId]?.levelId === level);
  ui().setWallDisplay('low');
  ui().setCamera('top');
  ui().setRenderQuality('high');
  expect(ui()).toMatchObject({ wallDisplay: 'low', camera: 'top', renderQuality: 'high' });
  expect(state().canUndo).toBe(false);
  expect(getDocument()).toEqual(doc);
});

it('reconciles selection and active level after undo and replacement', () => {
  const first = ui().activeLevelId;
  transaction('level', (run) => {
    run((d) => addLevelRecipe(d, {}));
  });
  const level = Object.keys(getDocument().levels).find((id) => id !== first);
  if (!level) throw Error('Missing second level');
  ui().setActiveLevelId(level);
  ui().select(['removed']);
  ui().setHover('removed');
  undo();
  expect(ui()).toMatchObject({ selection: [], hoverId: null, activeLevelId: first });
  replaceDocument(ProjectDocument.parse(apartment));
  expect(getDocument().levels[ui().activeLevelId ?? '']?.order).toBe(0);
});

it('validates, persists and subscribes to preferences outside the project', () => {
  const key = 'mebliarnyk.prefs.v1';
  const data = new Map([[key, '{bad']]);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k),
    setItem: (k: string, v: string) => data.set(k, v),
  });
  const before = state();
  const prefs = createPreferences();
  const listener = vi.fn();
  const stop = prefs.subscribe(listener);
  expect(prefs.getState()).toMatchObject({
    units: 'cm',
    gridMm: 50,
    wallThicknessMm: 100,
    windowWidthMm: 1200,
  });
  expect(prefs.update({ gridMm: 0 })).toBe(false);
  expect(prefs.update({ doorWidthMm: -1 })).toBe(false);
  expect(prefs.update({ theme: 'dark', units: 'mm', angleStep: 45, snap: { walls: false } })).toBe(
    true,
  );
  stop();
  expect(listener).toHaveBeenCalledTimes(1);
  expect(createPreferences().getState()).toMatchObject({
    units: 'mm',
    theme: 'dark',
    angleStep: 45,
    snap: { walls: false, objects: true },
  });
  expect(state()).toBe(before);
  data.set(key, '{"angleStep":24}');
  expect(createPreferences().getState().angleStep).toBe(15);
});

it('keeps preferences usable when browser storage is denied', () => {
  const denied = () => {
    throw Error('denied');
  };
  vi.stubGlobal('localStorage', { getItem: denied, setItem: denied });
  const prefs = createPreferences();
  expect(prefs.update({ renderQuality: 'high' })).toBe(true);
  expect(prefs.getState().renderQuality).toBe('high');
});
