import { createEmptyProject, type ProjectDocument } from '@/domain';
import { replaceDocument } from '@/state';
import { Button, Dialog } from '@/ui';
import { shortcuts, report } from './hotkeys/hotkeys';
import { CommandPalette } from './CommandPalette';
import { About } from './About';

export function Dialogs({
  dialog,
  close,
  showKeys,
  showPalette,
  recent,
  remember,
}: {
  dialog: 'keys' | 'new' | 'palette' | 'about' | ProjectDocument;
  close: () => void;
  showKeys?: () => void;
  showPalette?: () => void;
  recent?: string[];
  remember?: (label: string) => void;
}) {
  function replace(doc: ProjectDocument) {
    report(replaceDocument(doc));
    close();
  }
  function start() {
    replace(createEmptyProject('Новий проєкт'));
  }
  return (
    <>
      {dialog === 'about' && <About close={close} />}
      {dialog === 'palette' && (
        <CommandPalette
          close={close}
          showKeys={showKeys}
          recent={recent ?? []}
          remember={remember}
        />
      )}
      {dialog === 'keys' && (
        <Dialog title="Гарячі клавіші" close={close}>
          {showPalette && <Button onClick={showPalette}>Відкрити палітру команд</Button>}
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
                void import('./files')
                  .then((m) => m.backup())
                  .then((ok) => {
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
