import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { type ProjectDocument } from '@/domain';
import {
  commandMessages,
  redo,
  renameProject,
  undo,
  useDocumentStore,
  useTransientStore,
} from '@/state';
import { Button, Field, IconButton, Segmented } from '@/ui';
import { TabStrip } from './TabStrip';
import { matchKey } from './hotkeys/hotkeys';
const Dialogs = lazy(() => import('./Dialogs').then((m) => ({ default: m.Dialogs })));
const modes = ['2d', 'split', '3d'] as const;
export function Toolbar() {
  const name = useDocumentStore((s) => s.doc.name);
  const canUndo = useDocumentStore((s) => s.canUndo);
  const canRedo = useDocumentStore((s) => s.canRedo);
  const view = useTransientStore((s) => s.viewMode);
  const change = useTransientStore((s) => s.setViewMode);
  const notify = useTransientStore((s) => s.notify);
  const [dialog, open] = useState<'keys' | 'new' | 'palette' | 'about' | ProjectDocument>();
  const [recent, setRecent] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const close = () => open(undefined);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      const action = matchKey(event);
      if (action === 'palette' || action === 'keys') {
        event.preventDefault();
        open(action);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  async function read(input: HTMLInputElement) {
    const selected = input.files?.[0];
    input.value = '';
    if (!selected) return;
    const { importProject } = await import('./files');
    const result = await importProject(selected);
    if (result.ok) open(result.value);
    else notify(result.error);
  }
  return (
    <>
      <header className="topbar" role="toolbar" aria-label="Панель інструментів">
        <h1>
          <img alt="" src={import.meta.env.BASE_URL + 'favicon.svg'} />
          меблярник.
        </h1>
        <Field
          compact
          key={name}
          label="Назва проєкту"
          value={name}
          commit={(v) => {
            const r = renameProject(v);
            return r.ok ? undefined : commandMessages[r.reason];
          }}
        />
        <TabStrip />
        <div className="actions">
          <IconButton label="Скасувати дію" icon="undo" disabled={!canUndo} onClick={undo} />
          <IconButton label="Повторити дію" icon="redo" disabled={!canRedo} onClick={redo} />
        </div>
        <Segmented
          label="Вигляд"
          options={['2D', '2D + 3D', '3D']}
          value={modes.indexOf(view)}
          onChange={(i) => {
            const mode = modes[i];
            if (mode) change(mode);
          }}
        />
        <div className="files">
          <Button
            icon="plus"
            aria-label="Новий проєкт"
            title="Новий проєкт"
            onClick={() => open('new')}
          >
            <span>Новий</span>
          </Button>
          <input
            hidden
            aria-label="Файл проєкту"
            ref={file}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void read(e.currentTarget)}
          />
          <Button
            icon="upload"
            aria-label="Імпорт"
            title="Імпорт"
            onClick={() => file.current?.click()}
          >
            <span>Імпорт</span>
          </Button>
          <Button
            icon="download"
            className="primary"
            aria-label="Експорт"
            title="Експорт"
            onClick={() => void import('./files').then((m) => m.backup())}
          >
            <span>Експорт</span>
          </Button>
          <Button onClick={() => open('about')}>Про програму</Button>
          <IconButton label="Гарячі клавіші" icon="keys" onClick={() => open('keys')} />
        </div>
      </header>
      {dialog && (
        <Suspense>
          <Dialogs
            dialog={dialog}
            close={close}
            showKeys={() => open('keys')}
            showPalette={() => open('palette')}
            recent={recent}
            remember={(label) =>
              setRecent((old) => [label, ...old.filter((item) => item !== label)].slice(0, 5))
            }
          />
        </Suspense>
      )}
    </>
  );
}
