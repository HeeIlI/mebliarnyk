import {
  lazy,
  Suspense,
  useState,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ContextType,
} from 'react';
import { useDocumentStore, useTransientStore } from '@/state';
import { Button, IconButton } from '@/ui';
import { Projects } from './projects';
import { report } from './hotkeys/hotkeys';
import './tabs.css';

const Manager = lazy(() => import('./ProjectManager').then((m) => ({ default: m.ProjectManager })));
export function TabStrip() {
  const workspace = useContext(Projects);
  return workspace && <Strip {...workspace} />;
}

function Strip({ tabs, db }: NonNullable<ContextType<typeof Projects>>) {
  const { tabs: rows, activeTabId } = useSyncExternalStore(tabs.subscribe, tabs.getState);
  const [dialog, open] = useState<'projects' | 'actions' | 'rename'>();
  const active = useRef<HTMLButtonElement>(null);
  const status = useTransientStore((s) => s.saveStatus);
  const name = useDocumentStore((s) => s.doc.name);
  const variant = useDocumentStore((s) => s.doc.variantName);
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    function key(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.defaultPrevented ||
        e.altKey ||
        document.querySelector('dialog[open]')
      )
        return;
      const index = rows.findIndex((t) => t.tabId === activeTabId);
      const target =
        e.code === 'Tab'
          ? rows[(index + (e.shiftKey ? -1 : 1) + rows.length) % rows.length]
          : /^Digit[1-9]$/.test(e.code)
            ? rows[e.code === 'Digit9' ? rows.length - 1 : Number(e.code.slice(5)) - 1]
            : undefined;
      if (e.code === 'KeyO') open('projects');
      else if (target) void tabs.switchTab(target.tabId).then(report);
      else if (e.code === 'KeyT') void tabs.newTab().then(report);
      else if (e.code === 'KeyW') void tabs.closeTab(activeTabId).then(report);
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [tabs, rows, activeTabId]);
  return (
    <>
      <div className="design-tabs" role="tablist" aria-label="Дизайни">
        {rows.map(({ tabId }, index) => {
          const selected = tabId === activeTabId;
          const doc = tabs.document(tabId);
          const title =
            (selected ? name : doc?.name) +
            ((selected ? variant : doc?.variantName)
              ? ' · ' + (selected ? variant : doc?.variantName)
              : '');
          const close = () => void tabs.closeTab(tabId).then(report);
          return (
            <div
              key={tabId}
              draggable
              onDragStart={(e) => e.dataTransfer.setData('application/x-design', tabId)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                report(tabs.moveTab(e.dataTransfer.getData('application/x-design'), index));
              }}
              onMouseDown={(e) => {
                // Chromium can start autoscroll on middle-button down before auxclick.
                if (e.button === 1) e.preventDefault();
              }}
              onAuxClick={(e) => {
                if (e.button === 1) close();
              }}
            >
              <button
                ref={selected ? active : undefined}
                role="tab"
                onContextMenu={(e) => {
                  e.preventDefault();
                  void tabs.switchTab(tabId).then((r) => (r.ok ? open('actions') : report(r)));
                }}
                onDoubleClick={() => open('rename')}
                title={title}
                aria-selected={selected}
                data-status={selected ? status : undefined}
                onClick={() => void tabs.switchTab(tabId).then(report)}
              >
                {title}
              </button>
              <Button
                aria-label={'Закрити вкладку ' + title}
                title="Закрити вкладку (Ctrl+W)"
                onClick={close}
              >
                ×
              </Button>
            </div>
          );
        })}
      </div>
      <IconButton
        label="Відкрити проєкт"
        title="Відкрити проєкт (Ctrl+O)"
        icon="list"
        onClick={() => open('projects')}
      />
      <IconButton label="Дії вкладки" icon="copy" onClick={() => open('actions')} />
      {dialog && (
        <Suspense>
          <Manager tabs={tabs} db={db} mode={dialog} close={() => open(undefined)} />
        </Suspense>
      )}
      <IconButton
        label="Нова вкладка"
        title="Нова вкладка (Ctrl+T)"
        icon="plus"
        onClick={() => void tabs.newTab().then(report)}
      />
    </>
  );
}
