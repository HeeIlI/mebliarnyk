// @vitest-environment jsdom
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { createEmptyProject, type ProjectDocument } from '@/domain';
import { initPersistence, MemoryProjectRepository } from './index';

const repo = () => new MemoryProjectRepository();
let db: MemoryProjectRepository;
let doc: ProjectDocument;
let commit: () => void;
const setSaveStatus = vi.fn(),
  notify = vi.fn(),
  unsub = vi.fn();
function boot() {
  return initPersistence({
    getDocument: () => doc,
    replaceDocument: (value) => {
      doc = value;
    },
    onCommit: (fn) => {
      commit = fn;
      return unsub;
    },
    setSaveStatus,
    notify,
    repository: db,
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  db = repo();
  doc = createEmptyProject('Дім');
});
afterEach(() => {
  boot().dispose();
  vi.useRealTimers();
});
it('restores an identical document and alerts no listeners on startup', async () => {
  await db.save(doc);
  const original = doc;
  doc = createEmptyProject('Інший');
  const handle = boot();
  expect(boot()).toBe(handle);
  await handle.ready;
  expect(doc).toEqual(original);
  expect(setSaveStatus).toHaveBeenLastCalledWith('saved');
  handle.dispose();
  handle.dispose();
  expect(unsub).toHaveBeenCalledTimes(1);
});
it('debounces 800 ms, then requests idle time, then saves the latest document', async () => {
  await boot().ready;
  const save = vi.spyOn(db, 'save');
  commit();
  await vi.advanceTimersByTimeAsync(799);
  doc = { ...doc, name: 'Останній' };
  commit();
  await vi.advanceTimersByTimeAsync(799);
  expect(save).not.toHaveBeenCalled();
  expect(setSaveStatus).toHaveBeenLastCalledWith('saving');
  await vi.advanceTimersByTimeAsync(5);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith(doc);
  expect(setSaveStatus).toHaveBeenLastCalledWith('saved');
});
it('flushes on pagehide and cancels pending callbacks', async () => {
  const handle = boot();
  await handle.ready;
  const save = vi.spyOn(db, 'save');
  commit();
  window.dispatchEvent(new Event('pagehide'));
  await handle.flush();
  expect(save).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2000);
  expect(save).toHaveBeenCalledTimes(1);
});
it('never marks a newer revision saved during a slow save', async () => {
  const handle = boot();
  await handle.ready;
  let finish = () => {};
  vi.spyOn(db, 'save').mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  commit();
  const first = handle.flush();
  doc = { ...doc, name: 'Нове' };
  commit();
  finish();
  expect(await first).toBe(false);
  expect(await handle.flush()).toBe(true);
  expect(await db.load(doc.id)).toEqual(doc);
});
it.each(['{', null, { schemaVersion: 1 }, { schemaVersion: 0, rooms: [] }])(
  'quarantines invalid stored data %j',
  async (raw) => {
    await db.setLastProjectId('old');
    vi.spyOn(db, 'load').mockResolvedValueOnce(raw);
    const quarantine = vi.spyOn(db, 'quarantine');
    await boot().ready;
    expect(quarantine).toHaveBeenCalledTimes(1);
    expect(quarantine.mock.calls[0]?.[0]).toEqual(raw);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('збережено окремо'));
    expect(await db.getLastProjectId()).toBe(doc.id);
    expect(doc.rooms).toEqual({});
  },
);
it('falls back to memory when IndexedDB is unavailable', async () => {
  vi.spyOn(db, 'getLastProjectId').mockRejectedValue(new Error('blocked'));
  const handle = boot();
  await handle.ready;
  expect(setSaveStatus).toHaveBeenLastCalledWith('unavailable');
  commit();
  expect(await handle.flush()).toBe(false);
  expect(setSaveStatus).toHaveBeenLastCalledWith('unavailable');
});
it('warns before unload on quota failure and recovers on retry', async () => {
  const handle = boot();
  await handle.ready;
  vi.spyOn(db, 'save').mockRejectedValueOnce(new Error('quota'));
  commit();
  expect(await handle.flush()).toBe(false);
  expect(setSaveStatus).toHaveBeenLastCalledWith('error');
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
  await handle.flush();
  expect(setSaveStatus).toHaveBeenLastCalledWith('saved');
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
});
it('disposes safely under Strict Mode while still opening', async () => {
  const a = boot();
  a.dispose();
  const b = boot();
  await Promise.all([a.ready, b.ready]);
  b.dispose();
  expect(unsub).toHaveBeenCalledTimes(1);
});

it('stores the tab order with the active document and removes only closed projects', async () => {
  const other = createEmptyProject('Другий');
  await db.save(other);
  await db.save(doc, [other.id, doc.id]);
  expect(await db.session()).toEqual([other.id, doc.id]);
  expect(await db.list()).toHaveLength(2);
  expect(await db.remove(doc.id)).toBe(false);
  await db.save(doc, [doc.id]);
  expect(await db.remove(other.id)).toBe(true);
  expect(await db.load(other.id)).toBeUndefined();
  expect(await db.load(doc.id)).toEqual(doc);
});

it('restores valid neighbours and keeps corrupt neighbours out of the session', async () => {
  const other = createEmptyProject('Другий');
  await db.save(other);
  await db.save(doc, [other.id, 'missing', doc.id]);
  const handle = boot();
  await handle.ready;
  expect(await handle.documents()).toEqual([other, doc]);
  expect(await handle.load('missing')).toBeUndefined();
  await handle.saveTabs([doc.id]);
  expect(await db.session()).toEqual([doc.id]);
});
