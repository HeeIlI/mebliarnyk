import { createStore } from 'zustand/vanilla';
import { createEmptyProject, newId, type ProjectDocument } from '@/domain';
import {
  captureTab,
  fail,
  getDocument,
  replaceDocument,
  restoreTab,
  type CommandResult,
} from './store';
import { useTransientStore } from './transient';

const tabFor = (projectId: string) => ({ tabId: newId(), projectId });
const success = (id: string): CommandResult => ({ ok: true, id });

// The document store owns the active tab. Only inactive tabs need a snapshot.
export function createTabs(
  flush: () => Promise<boolean>,
  load?: (id: string) => Promise<ProjectDocument | undefined>,
) {
  const first = tabFor(getDocument().id);
  const session = createStore(() => ({ tabs: [first], activeTabId: first.tabId }));
  const inactive = new Map<string, ReturnType<typeof captureTab>>();
  let busy = false;

  async function afterSave(action: () => CommandResult): Promise<CommandResult> {
    if (busy) return fail('tabBusy');
    busy = true;
    const before = getDocument();
    try {
      try {
        if (!(await flush()) || before !== getDocument()) return fail('saveFailed');
      } catch {
        return fail('saveFailed');
      }
      return action();
    } finally {
      busy = false;
    }
  }

  function activate(tabId: string, close = false) {
    const { activeTabId, tabs } = session.getState();
    const target = inactive.get(tabId);
    if (!target) return fail('missing');
    if (!close) inactive.set(activeTabId, captureTab());
    inactive.delete(tabId);
    restoreTab(target);
    session.setState({
      activeTabId: tabId,
      tabs: close ? tabs.filter((t) => t.tabId !== activeTabId) : tabs,
    });
    return success(tabId);
  }

  async function switchTab(tabId: string) {
    if (session.getState().activeTabId === tabId) return success(tabId);
    if (!inactive.has(tabId)) return fail('missing');
    return afterSave(() => activate(tabId));
  }

  async function openProject(id: string) {
    const { tabs } = session.getState();
    const existing = tabs.find((t) => t.projectId === id);
    if (existing) return switchTab(existing.tabId);
    if (!load) return fail('missing');
    if (busy) return fail('tabBusy');
    if (tabs.length >= 12) return fail('tabLimit');
    busy = true;
    let doc;
    try {
      doc = await load(id);
    } catch {
      return fail('loadFailed');
    } finally {
      busy = false;
    }
    if (!doc || doc.id !== id) return fail('missing');
    return openDocument(doc);
  }

  async function openDocument(doc: ProjectDocument, replaceLast = false) {
    const { tabs, activeTabId } = session.getState();
    if (tabs.length >= 12) return fail('tabLimit');
    return afterSave(() => {
      const current = captureTab();
      const result = replaceDocument(doc);
      if (!result.ok) return result;
      const { camera, viewCenter, scale } = useTransientStore.getInitialState();
      useTransientStore.setState({ camera, viewCenter, scale });
      if (!replaceLast) inactive.set(activeTabId, current);
      const tab = tabFor(doc.id);
      session.setState({ tabs: replaceLast ? [tab] : [...tabs, tab], activeTabId: tab.tabId });
      return success(tab.tabId);
    });
  }

  function duplicateAsVariant(variantName?: string) {
    const now = new Date().toISOString();
    return openDocument({
      ...getDocument(),
      id: newId(),
      createdAt: now,
      updatedAt: now,
      variantName,
    });
  }

  async function closeTab(tabId: string) {
    if (busy) return fail('tabBusy');
    const { tabs, activeTabId } = session.getState();
    const index = tabs.findIndex((t) => t.tabId === tabId);
    if (index < 0) return fail('missing');
    if (tabId !== activeTabId) {
      inactive.delete(tabId);
      session.setState({ tabs: tabs.filter((t) => t.tabId !== tabId) });
      return success(tabId);
    }
    const next = tabs[index + 1] ?? tabs[index - 1];
    if (!next) return openDocument(createEmptyProject('Новий проєкт'), true);
    return afterSave(() => activate(next.tabId, true));
  }

  function moveTab(tabId: string, toIndex: number) {
    if (busy) return fail('tabBusy');
    const tabs = [...session.getState().tabs];
    if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= tabs.length) return fail('invalid');
    const index = tabs.findIndex((t) => t.tabId === tabId);
    if (index < 0) return fail('missing');
    const [tab] = tabs.splice(index, 1);
    if (!tab) return fail('missing');
    tabs.splice(toIndex, 0, tab);
    session.setState({ tabs });
    return success(tabId);
  }

  return {
    getState: session.getState,
    subscribe: session.subscribe,
    newTab: () => openDocument(createEmptyProject('Новий проєкт')),
    openProject,
    duplicateAsVariant,
    switchTab,
    closeTab,
    moveTab,
  };
}
