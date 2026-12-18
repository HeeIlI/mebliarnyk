import { createEmptyProject, type ProjectDocument } from '@/domain';
import { replaceDocument } from '@/state';
import { Button, Dialog } from '@/ui';
import { shortcuts, report } from './hotkeys/hotkeys';

export function Dialogs({
  dialog,
  close,
}: {
  dialog: 'keys' | 'new' | ProjectDocument;
  close: () => void;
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
