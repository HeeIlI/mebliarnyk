import { useRef, useState } from 'react';
import { createEmptyProject, type ProjectDocument } from '@/domain';
import { exportProject, importProject, serializeProject } from '@/io';
import {
  commandMessages,
  getDocument,
  redo,
  renameProject,
  replaceDocument,
  undo,
  useDocumentStore,
  useTransientStore,
} from '@/state';
import { Button, Dialog, Field, IconButton } from '@/ui';
import { shortcuts, report } from './hotkeys/hotkeys';
import { desktopExport } from './desktop';

async function backup() {
  const doc = getDocument();
  const result = desktopExport(serializeProject(doc));
  if (result) return result;
  exportProject(doc);
  return true;
}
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
  function replace(doc: ProjectDocument) {
    report(replaceDocument(doc));
    close();
  }
  function start() {
    replace(createEmptyProject('Новий проєкт'));
  }
  async function read(input: HTMLInputElement) {
    const selected = input.files?.[0];
    input.value = '';
    if (!selected) return;
    const result = await importProject(selected);
    if (result.ok) open(result.value);
    else notify(result.error);
  }
  return (
    <>
      <header className="topbar" role="toolbar" aria-label="Панель інструментів">
        <h1>
          <img alt="" src={import.meta.env.BASE_URL + 'favicon.svg'} />
          Меблярник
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
            onClick={() => void backup()}
          >
            <span>Експорт</span>
          </Button>
          <IconButton label="Гарячі клавіші" icon="keys" onClick={() => open('keys')} />
        </div>
      </header>
      {dialog === 'keys' && (
        <Dialog title="Гарячі клавіші" close={close}>
          {shortcuts.map(([id, key, text]) => (
            <p className="pair" key={id}>
              {text}
              <kbd>{key}</kbd>
            </p>
          ))}
          <p>
            Панорама — пробіл і перетягування або середня кнопка миші. Alt вимикає прив’язку до
            сітки. Shift дозволяє вільне обертання.
          </p>
        </Dialog>
      )}
      {dialog === 'new' && (
        <Dialog title="Новий проєкт" close={close}>
          <p>Поточний проєкт буде замінено. Спершу експортувати?</p>
          <footer>
            <Button onClick={close}>Скасувати</Button>
            <Button onClick={start}>Створити</Button>
            <Button
              className="primary"
              onClick={() =>
                void backup().then((ok) => {
                  if (ok) start();
                })
              }
            >
              Експортувати і створити
            </Button>
          </footer>
        </Dialog>
      )}
      {typeof dialog === 'object' && (
        <Dialog title="Імпорт проєкту" close={close}>
          <p>
            Замінити поточний проєкт на «{dialog.name}»? Незбережені у файлі зміни буде втрачено.
          </p>
          <footer>
            <Button onClick={close}>Скасувати</Button>
            <Button className="primary" onClick={() => replace(dialog)}>
              Імпортувати
            </Button>
          </footer>
        </Dialog>
      )}
    </>
  );
}
