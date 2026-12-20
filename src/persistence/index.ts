import { createEmptyProject, type ProjectDocument } from '@/domain';
import { migrate } from '@/io';
import { autosave } from './autosave';
import { watchTabs } from './channel';
import {
  DexieProjectRepository,
  MemoryProjectRepository,
  type ProjectRepository,
} from './repository';
export { DexieProjectRepository, MemoryProjectRepository, type ProjectRepository };

type Dependencies = {
  getDocument: () => ProjectDocument;
  onCommit: (listener: () => void) => () => void;
  replaceDocument: (doc: ProjectDocument) => void;
  setSaveStatus: Parameters<typeof autosave>[2];
  notify: (message: string) => void;
  onConflict?: () => void;
  repository?: ProjectRepository;
};
type Handle = {
  ready: Promise<void>;
  dispose: () => void;
  flush: () => Promise<boolean>;
  saveTabs: (ids: string[]) => Promise<boolean>;
  load: (id: string) => Promise<ProjectDocument | undefined>;
  documents: () => Promise<ProjectDocument[]>;
  listProjects: ProjectRepository['list'];
  deleteProject: ProjectRepository['remove'];
};
let active: Handle | undefined;

export function initPersistence(deps: Dependencies): Handle {
  if (active) return active;
  const { getDocument, notify, setSaveStatus } = deps;
  let disposed = false;
  let unsubscribe: (() => void) | undefined;
  let saver: ReturnType<typeof autosave> | undefined;
  let tabs: ReturnType<typeof watchTabs>;
  let repo: ProjectRepository | undefined;
  let available = true;
  let order: string[] | undefined;

  async function load(id: string) {
    const result = migrate(await repo?.load(id));
    if (result.ok && result.value.id === id) return result.value;
  }
  async function documents() {
    const doc = getDocument();
    const ids = (await repo?.session()) ?? [];
    if (!ids.includes(doc.id)) return [doc];
    const docs = await Promise.all(
      ids.map((id) => (id === doc.id ? Promise.resolve(doc) : load(id))),
    );
    return docs.filter((item): item is ProjectDocument => !!item);
  }

  async function start() {
    setSaveStatus('saving');
    let restored = false;
    try {
      const db = deps.repository ?? new DexieProjectRepository();
      repo = db;
      const id = await db.getLastProjectId();
      if (disposed) return;
      if (id) {
        const raw = await db.load(id);
        if (disposed) return;
        const result = migrate(raw);
        if (result.ok && result.value.id === id) {
          deps.replaceDocument(result.value);
          restored = true;
        } else {
          const reason = result.ok ? 'Ідентифікатор проєкту не збігається' : result.error;
          await db.quarantine(raw, reason, id);
          if (disposed) return;
          deps.replaceDocument(createEmptyProject('Новий проєкт'));
          notify('Попередній проєкт пошкоджено, його збережено окремо');
        }
      }
    } catch {
      if (disposed) return;
      repo?.close?.();
      repo = new MemoryProjectRepository();
      available = false;
    }
    saver = autosave(
      repo,
      getDocument,
      (status) => {
        if (!disposed) setSaveStatus(available ? status : 'unavailable');
      },
      () => order,
    );
    if (restored) setSaveStatus('saved');
    else {
      saver.changed();
      await saver.flush();
      if (disposed) return;
    }
    if (deps.onConflict) tabs = watchTabs(() => getDocument().id, deps.onConflict);
    unsubscribe = deps.onCommit(() => {
      tabs?.update();
      saver?.changed();
    });
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    active = undefined;
    unsubscribe?.();
    tabs?.dispose();
    if (saver) saver.dispose();
    else repo?.close?.();
  }
  const ready = start();
  active = {
    ready,
    dispose,
    load,
    documents,
    listProjects: () => repo?.list() ?? Promise.resolve([]),
    deleteProject: (id) => repo?.remove(id) ?? Promise.resolve(false),
    saveTabs: async (ids) => {
      if (!saver || disposed || !ids.includes(getDocument().id)) return false;
      order = [...ids];
      saver.changed();
      return (await saver.flush()) && available;
    },
    flush: async () => {
      if (!saver) await ready;
      if (!saver || disposed) return false;
      return (await saver.flush()) && available;
    },
  };
  return active;
}
export { savePlanImage, getBlobUrl, collectAssets, restoreAssets } from './images';
