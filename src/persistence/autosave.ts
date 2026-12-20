import type { ProjectDocument } from '@/domain';
import type { ProjectRepository } from './repository';

type SaveStatus = 'saved' | 'saving' | 'error' | 'unavailable';

async function requestPersistence() {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // An origin can still store data without a persistence grant.
  }
}
export function autosave(
  repository: ProjectRepository,
  getDocument: () => ProjectDocument,
  report: (status: SaveStatus) => void,
  order?: () => string[] | undefined,
) {
  let cancel = () => {};
  let revision = 0,
    written = 0,
    target = 0;
  let writer: Promise<void> | undefined;
  let failed = false,
    asked = false;

  async function write() {
    while (written < target) {
      const snapshot = revision;
      try {
        const tabs = order?.();
        if (tabs) await repository.save(getDocument(), tabs);
        else await repository.save(getDocument());
        written = snapshot;
        failed = false;
        if (!asked) {
          asked = true;
          void requestPersistence();
        }
        if (written === revision) report('saved');
      } catch {
        failed = true;
        report('error');
        return;
      }
    }
  }
  function flush(): Promise<boolean> {
    cancel();
    if (written === revision) return Promise.resolve(true);
    target = revision;
    if (!writer)
      writer = write().finally(() => {
        writer = undefined;
      });
    return writer.then(() => written === revision);
  }
  const force = () => {
    void flush();
  };
  function changed() {
    revision++;
    report('saving');
    cancel();
    const timer = setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        const idle = window.requestIdleCallback(force, { timeout: 1000 });
        cancel = () => window.cancelIdleCallback(idle);
      } else {
        const delay = setTimeout(force, 0);
        cancel = () => clearTimeout(delay);
      }
    }, 800);
    cancel = () => clearTimeout(timer);
  }
  function onVisibility() {
    if (document.visibilityState === 'hidden') force();
  }
  function beforeUnload(event: BeforeUnloadEvent) {
    if (failed && written < revision) event.preventDefault();
  }
  window.addEventListener('pagehide', force);
  window.addEventListener('beforeunload', beforeUnload);
  document.addEventListener('visibilitychange', onVisibility);
  function dispose() {
    window.removeEventListener('pagehide', force);
    window.removeEventListener('beforeunload', beforeUnload);
    document.removeEventListener('visibilitychange', onVisibility);
    void flush().finally(() => repository.close?.());
  }
  return { flush, changed, dispose };
}
