import { createContext } from 'react';
import { createTabs } from '@/state';
import type { initPersistence } from '@/persistence';

export async function openWorkspace(db: ReturnType<typeof initPersistence>) {
  await db.ready;
  const tabs = createTabs(db.flush, db.load, await db.documents());
  const persist = () => {
    void db.saveTabs(tabs.getState().tabs.map((t) => t.projectId));
  };
  const stop = tabs.subscribe(persist);
  return { tabs, db, stop };
}

export const Projects = createContext<Awaited<ReturnType<typeof openWorkspace>> | null>(null);
