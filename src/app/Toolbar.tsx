import { lazy, Suspense, useRef, useState } from 'react';
import { type ProjectDocument } from '@/domain';
import {
  commandMessages,
  redo,
  renameProject,
  undo,
  useDocumentStore,
  useTransientStore,
} from '@/state';
import { Button, Field, IconButton } from '@/ui';
const Dialogs = lazy(() => import('./Dialogs').then((m) => ({ default: m.Dialogs })));
export function Toolbar() {
  const name = useDocumentStore((s) => s.doc.name);
  const canUndo = useDocumentStore((s) => s.canUndo);
  const canRedo = useDocumentStore((s) => s.canRedo);
  const view = useTransientStore((s) => s.viewMode);
  const change = useTransientStore((s) => s.setViewMode);
  const notify = useTransientStore((s) => s.notify);
  const [dialog, open] = useState<'keys' | 'new' | ProjectDocument>();
  const file = useRef<HTMLInputElement>(null);
  const close = () => open(undefined);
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
        <div className="actions">
          <IconButton label="Скасувати дію" icon="undo" disabled={!canUndo} onClick={undo} />
          <IconButton label="Повторити дію" icon="redo" disabled={!canRedo} onClick={redo} />
        </div>
        <div className="segment">
          {(
            [
              ['2d', '2D'],
              ['split', '2D + 3D'],
              ['3d', '3D'],
            ] as const
          ).map(([mode, label]) => (
            <Button
              key={mode}
              aria-label={label}
              aria-pressed={view === mode}
              onClick={() => change(mode)}
            >
              {label}
            </Button>
          ))}
        </div>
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
          <IconButton label="Гарячі клавіші" icon="keys" onClick={() => open('keys')} />
        </div>
      </header>
      {dialog && (
        <Suspense>
          <Dialogs dialog={dialog} close={close} />
        </Suspense>
      )}
    </>
  );
}
